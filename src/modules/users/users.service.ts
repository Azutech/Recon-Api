import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes, createHash } from 'crypto';
import * as jwt from 'jsonwebtoken';
import { hash, compare } from 'bcrypt';
import { CookieOptions, Response } from 'express';
import { isBefore, format } from 'date-fns';
import {
  AcceptInviteDto,
  ForgotPasswordDto,
  InviteUserDto,
  ResetPasswordDto,
  LoginDto,
  ResendCodeDto,
  VerifyEmailDto,
} from './dto/user.dto';
import { IClientMeta } from 'src/common/decorators/client-meta.decorator';
import { JwtService } from 'src/guards/jwt/jwt.service';
import { UserRepository } from './repository/user.repository';
import { CompanyRepository } from '../companies/repository/company.repository';
import { MailService } from 'src/email/template/invite.template';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import { UserinvitesRepository } from '../userinvites/repository/userinvites.repository';
import { Status, UserRoles } from './utils/enum/util.enum';
import { PrismaService } from 'prisma/prisma.service';
import { User } from '../../../generated/prisma/client';
import {
  EmailVerificationService,
  RESEND_COOLDOWN_SECONDS,
} from './email-verification.service';

import { Request } from 'express';

/** The founder has isAdmin; users invited before isAdmin was set from the role only have role 'admin'. */
const isAdminUser = (u: { isAdmin: boolean; role: string }) =>
  u.isAdmin || u.role === UserRoles.RWX_ADMIN;

const RESET_TTL_MINUTES = 30;
const RESET_PURPOSE = 'password_reset';

/**
 * Reset links are signed with the user's current password hash as part of the
 * secret, so a link stops working once the password changes (it works once).
 */
const resetSecret = (passwordHash: string) =>
  `${process.env.JWT_ACCESS_SECRET}:${passwordHash}`;

const refreshCookieOptions = (): CookieOptions => {
  const prod = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: prod,
    sameSite: prod ? 'none' : 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
};

@Injectable()
export class UsersService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly companyRepository: CompanyRepository,
    private readonly userRepository: UserRepository,
    private readonly mailService: MailService,
    private readonly auditRepository: AuditRepository,
    private readonly userinvitesRepository: UserinvitesRepository,
    private readonly emailVerification: EmailVerificationService,
  ) {}

  /** Public: lets the signup form say an email is taken on the first step. */
  async isEmailAvailable(email: string) {
    // Signup stores emails trimmed and lowercased, so compare the same way.
    const normalized = email?.trim().toLowerCase() ?? '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new BadRequestException('Invalid email address');
    }
    return !(await this.userRepository.emailExists(normalized));
  }

  async login(loginDto: LoginDto, clientMeta: IClientMeta, res: Response) {
    const theUser = await this.userRepository.emailExists(loginDto.email);
    if (!theUser) {
      throw new BadRequestException('User not found');
    }

    const isPasswordValid = await compare(
      loginDto.password,
      theUser?.passwordHash,
    );
    if (!isPasswordValid) {
      throw new BadRequestException('Invalid password');
    }

    // Checked after the password, so only the account owner can trigger a code.
    if (!theUser.isVerified) {
      const { sent } = await this.emailVerification.resend(theUser);
      throw new ForbiddenException({
        code: 'EMAIL_NOT_VERIFIED',
        message: sent
          ? `Confirm your email to sign in. We sent a code to ${theUser.email}.`
          : `Confirm your email to sign in. Use the code we sent to ${theUser.email}.`,
      });
    }

    return this.startSession(theUser, res);
  }

  /** Issues the access token and sets the refresh cookie. */
  private async startSession(user: User, res: Response) {
    const tokens = await this.jwtService.generateTokens({
      id: user.id,
      email: user.email,
      companyId: user.companyId,
      role: user.role,
      isAdmin: user.isAdmin,
    });
    await this.userRepository.updateUser(user.id, {
      refreshToken: await hash(tokens.refreshToken, 8),
    });

    res.cookie('refresh_token', tokens.refreshToken, refreshCookieOptions());

    return {
      user: user.email,
      accesstoken: tokens.accessToken,
    };
  }

  // ── VERIFY EMAIL ───────────────────────────────────────────────────────
  /** Confirms the emailed code, then signs the user in (same response as login). */
  async verifyEmail(
    dto: VerifyEmailDto,
    clientMeta: IClientMeta,
    res: Response,
  ) {
    const user = await this.userRepository.emailExists(dto.email);
    if (!user) throw new BadRequestException('That code is incorrect.');
    if (user.isVerified) {
      throw new ConflictException(
        'This email is already confirmed. Sign in with your password.',
      );
    }

    await this.emailVerification.check(user.id, dto.code);

    const verified = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: user.id },
        data: {
          isVerified: true,
          ...(user.status === Status.PENDING && { status: Status.ACTIVE }),
        },
      });
      await this.userRepository.deleteTokens(user.id, tx);
      await tx.auditTrail.create({
        data: {
          companyId: user.companyId,
          userId: user.id,
          action: 'VERIFY_EMAIL',
          entity: 'User',
          entityId: user.id,
          before: { isVerified: false, status: user.status },
          after: { isVerified: true, status: updated.status },
          ipAddress: clientMeta.ipAddress,
          userAgent: clientMeta.userAgent,
        },
      });
      return updated;
    });

    // The workspace founder gets the welcome email now that the address is confirmed.
    if (verified.isAdmin) {
      const company = await this.companyRepository.findById(verified.companyId);
      void this.mailService.sendWelcome(
        verified.email,
        verified.firstName,
        company?.companyName ?? 'your company',
      );
    }

    return this.startSession(verified, res);
  }

  // ── RESEND CODE ────────────────────────────────────────────────────────
  async resendCode(dto: ResendCodeDto) {
    const user = await this.userRepository.emailExists(dto.email);
    const generic = {
      success: true,
      message: `If ${dto.email} needs confirming, we've sent a new code.`,
    };
    if (!user || user.isVerified)
      return { ...generic, retryAfter: RESEND_COOLDOWN_SECONDS };

    const { sent, retryAfter } = await this.emailVerification.resend(user);
    if (!sent) {
      throw new HttpException(
        {
          message: `Wait ${retryAfter} seconds before asking for another code.`,
          code: 'RESEND_TOO_SOON',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return { ...generic, retryAfter };
  }

  async userDashboard(userId: string) {
    const getUser = await this.userRepository.findById(userId);

    const getcompany = await this.companyRepository.findById(getUser.companyId);

    const { passwordHash, ...safeUser } = getUser;

    return {
      ...safeUser,
      company: getcompany,
    };
  }

  // ── REFRESH TOKEN ──────────────────────────────────────────────────────
  async refreshTokens(userId: string, refreshToken: string, res: Response) {
    const theUser = await this.userRepository.findById(userId);

    if (!theUser || !theUser.refreshToken)
      throw new UnauthorizedException('Access denied');

    const tokenMatch = await compare(refreshToken, theUser.refreshToken);
    if (!tokenMatch) throw new UnauthorizedException('Access denied');

    const { accessToken, refreshToken: newRefreshToken } =
      await this.jwtService.generateTokens({
        id: theUser.id,
        email: theUser.email,
        companyId: theUser.companyId,
        role: theUser.role,
        isAdmin: theUser.isAdmin,
      });

    await this.userRepository.updateUser(theUser.id, {
      refreshToken: await hash(newRefreshToken, 8),
    });

    res.cookie('refresh_token', newRefreshToken, refreshCookieOptions());

    return {
      success: true,
      data: { accessToken },
    };
  }

  // ── LOGOUT ─────────────────────────────────────────────────────────────
  async logout(userId: string, clientMeta: IClientMeta, res: Response) {
    const user = await this.userRepository.findById(userId);

    await this.userRepository.updateUser(userId, {
      refreshToken: null,
    });

    await this.auditRepository.create({
      companyId: user.companyId,
      userId: user.id,
      action: user.companyId,
      entity: `User logged out`,
      entityId: null,
      ipAddress: clientMeta.ipAddress,
      userAgent: clientMeta.userAgent,
    });

    // Must match the options it was set with, or browsers keep the cookie.
    res.clearCookie('refresh_token', {
      ...refreshCookieOptions(),
      maxAge: undefined,
    });

    return {
      success: true,
      message: 'Logged out successfully',
    };
  }

  // ── INVITE USER ────────────────────────────────────────────────────────
  async inviteUser(
    dto: InviteUserDto,
    inviterId: string,
    clientMeta: IClientMeta,
  ) {
    const inviter = await this.userRepository.findById(inviterId);
    if (!isAdminUser(inviter)) {
      throw new ForbiddenException('Only admins can invite people.');
    }

    // check existing user
    const existingUser = await this.userRepository.emailExists(dto.email);
    if (existingUser)
      throw new ConflictException('User with this email already exists');

    // generate token
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    // Inviting the same email again replaces the earlier link.
    await this.userinvitesRepository.deletePending(
      inviter.companyId,
      dto.email,
    );
    await this.userinvitesRepository.addUserInvite({
      companyId: inviter.companyId,
      invitedBy: inviterId,
      email: dto.email,
      role: dto.role ?? UserRoles.RWX_USER,
      tokenHash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24hrs
    });

    const findCompany = await this.companyRepository.findById(
      inviter.companyId,
    );

    await this.mailService.sendInvite(
      dto.email,
      `${inviter.firstName} ${inviter.lastName}`,
      findCompany.companyName,
      rawToken, // send raw, store hashed
    );

    await this.auditRepository.create({
      companyId: inviter.companyId,
      userId: inviterId,
      action: 'INVITE_USER',
      entity: 'UserInvite',
      entityId: dto.email,
      before: null,
      after: { email: dto.email, role: dto.role },
      ipAddress: clientMeta.ipAddress,
      userAgent: clientMeta.userAgent,
    });

    return {
      success: true,
      message: `Invite sent to ${dto.email}`,
    };
  }

  // ── ACCEPT INVITE ──────────────────────────────────────────────────────
  async acceptInvite(dto: AcceptInviteDto, clientMeta: IClientMeta) {
    const tokenHash = createHash('sha256').update(dto.token).digest('hex');

    const invite = await this.userinvitesRepository.findToken(tokenHash);
    if (!invite) {
      throw new BadRequestException('Invite link is invalid');
    }
    if (invite.acceptedAt) {
      throw new BadRequestException(
        'This invite has already been used. Sign in with your email and password.',
      );
    }
    if (await this.userRepository.emailExists(invite.email)) {
      throw new ConflictException(
        'An account with this email already exists. Sign in instead.',
      );
    }

    const now = new Date();
    const isExpired = isBefore(invite.expiresAt, now);
    if (isExpired) {
      throw new BadRequestException(
        `Invite link expired on ${format(invite.expiresAt, 'MMM dd, yyyy hh:mm a')}`,
      );
    }

    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Password does not match');
    }

    const hashed = await hash(dto.password, 8);

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          firstName: dto.firstName,
          lastName: dto.lastName,
          email: invite.email,
          passwordHash: hashed,
          companyId: invite.companyId,
          avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(invite.email)}`,
          role: invite.role,
          // isAdmin is what the API checks for admin-only actions.
          isAdmin: invite.role === UserRoles.RWX_ADMIN,
          status: Status.ACTIVE,
          // The invite link was emailed to this address, so opening it proves ownership.
          isVerified: true,
        },
      });

      await tx.userInvite.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });

      await tx.auditTrail.create({
        data: {
          companyId: invite.companyId,
          userId: user.id,
          action: 'ACCEPT_INVITE',
          entity: 'User',
          entityId: user.id,
          before: null,
          after: { email: user.email, role: user.role },
          ipAddress: clientMeta.ipAddress,
          userAgent: clientMeta.userAgent,
        },
      });

      return user;
    });

    return {
      success: true,
      message: 'Account created successfully. You can now log in.',
      data: {
        email: result.email,
        firstName: result.firstName,
        lastName: result.lastName,
      },
    };
  }

  // ── FORGOT PASSWORD ────────────────────────────────────────────────────
  /** Always answers the same way, so it doesn't reveal which emails have accounts. */
  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.userRepository.emailExists(dto.email);
    if (user) {
      const token = jwt.sign(
        { sub: user.id, purpose: RESET_PURPOSE },
        resetSecret(user.passwordHash),
        { expiresIn: `${RESET_TTL_MINUTES}m` },
      );
      void this.mailService.sendPasswordReset(
        user.email,
        user.firstName,
        token,
        RESET_TTL_MINUTES,
      );
    }
    return {
      success: true,
      message: `If ${dto.email} has a Recon account, we've emailed a reset link.`,
    };
  }

  // ── RESET PASSWORD ─────────────────────────────────────────────────────
  async resetPassword(dto: ResetPasswordDto, clientMeta: IClientMeta) {
    const invalid = new BadRequestException(
      'This reset link is invalid or has already been used. Request a new one.',
    );
    const claims = jwt.decode(dto.token) as { sub?: string } | null;
    const user = claims?.sub
      ? await this.userRepository.findById(claims.sub)
      : null;
    if (!user) throw invalid;

    try {
      const payload = jwt.verify(dto.token, resetSecret(user.passwordHash)) as {
        purpose?: string;
      };
      if (payload.purpose !== RESET_PURPOSE) throw invalid;
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        throw new BadRequestException(
          'This reset link has expired. Request a new one.',
        );
      }
      throw invalid;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: await hash(dto.password, 8),
          // Sign out every session that used the old password.
          refreshToken: null,
          // Opening the emailed link proves they own the address.
          isVerified: true,
          ...(user.status === Status.PENDING && { status: Status.ACTIVE }),
        },
      });
      await tx.auditTrail.create({
        data: {
          companyId: user.companyId,
          userId: user.id,
          action: 'RESET_PASSWORD',
          entity: 'User',
          entityId: user.id,
          before: null,
          after: null,
          ipAddress: clientMeta.ipAddress,
          userAgent: clientMeta.userAgent,
        },
      });
    });

    return {
      success: true,
      message: 'Password changed. Sign in with your new password.',
      data: { email: user.email },
    };
  }

  private extractIpAddress(req?: Request): string | null {
    if (!req) return null;
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length) {
      return forwarded.split(',')[0].trim();
    }
    return req.ip ?? null;
  }

  // ── PENDING INVITES ────────────────────────────────────────────────────
  async getPendingInvites(companyId: string) {
    const invites = await this.userinvitesRepository.findPending(companyId);

    return {
      success: true,
      data: invites.map((i) => ({
        id: i.id,
        email: i.email,
        role: i.role,
        invitedBy: `${i.inviter.firstName} ${i.inviter.lastName}`.trim(),
        createdAt: i.createdAt,
        expiresAt: i.expiresAt,
      })),
    };
  }

  async getUserlist(companyId: string) {
    const users = await this.userRepository.findCompanyId(companyId);

    const safeUsers = users.map(
      ({
        passwordHash,
        avatar,
        companyId,
        refreshToken,
        firstName,
        lastName,
        ...user
      }) => ({
        ...user,
        name: `${firstName} ${lastName}`.trim(),
        // The founder is role 'user' with isAdmin; clients need both to show "Admin".
        isAdmin: isAdminUser(user),
      }),
    );

    return {
      success: true,
      data: safeUsers,
    };
  }
}

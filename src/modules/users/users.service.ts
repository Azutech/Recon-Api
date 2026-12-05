import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes, createHash } from 'crypto';
import { hash, compare } from 'bcrypt';
import { CookieOptions, Response } from 'express';
import { isAfter, isBefore, format } from 'date-fns';
import { AcceptInviteDto, InviteUserDto, LoginDto } from './dto/user.dto';
import { IClientMeta } from 'src/common/decorators/client-meta.decorator';
import { JwtService } from 'src/guards/jwt/jwt.service';
import { UserRepository } from './repository/user.repository';
import { CompanyRepository } from '../companies/repository/company.repository';
import { MailService } from 'src/email/template/invite.template';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import { UserinvitesRepository } from '../userinvites/repository/userinvites.repository';
import { Status, UserRoles } from './utils/enum/util.enum';
import { PrismaService } from 'prisma/prisma.service';

/**
 * The web app and API live on different sites in production (e.g. localhost or
 * Vercel → onrender.com), so the refresh cookie must be SameSite=None, which
 * browsers only accept together with Secure. Locally both run on localhost
 * (same site) over plain http, where Lax works and Secure would be dropped.
 */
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
  ) {}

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

    const tokens = await this.jwtService.generateTokens({
      id: theUser.id,
      email: theUser.email,
      companyId: theUser.companyId,
      role: theUser.role,
      isAdmin: theUser.isAdmin,
    });
    await this.userRepository.updateUser(theUser.id, {
      refreshToken: await hash(tokens.refreshToken, 8),
    });

    res.cookie('refresh_token', tokens.refreshToken, refreshCookieOptions());

    return {
      user: theUser.email,
      accesstoken: tokens.accessToken,
    };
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

    // check existing user
    const existingUser = await this.userRepository.emailExists(dto.email);
    if (existingUser)
      throw new ConflictException('User with this email already exists');

    // generate token
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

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
          isAdmin: false,
          status: Status.ACTIVE,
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

  async getUserlist(companyId: string) {
    const users = await this.userRepository.findCompanyId(companyId);

    const safeUsers = users.map(
      ({
        passwordHash,
        avatar,
        companyId,
        isAdmin,
        refreshToken,
        firstName,
        lastName,
        ...user
      }) => ({
        ...user,
        name: `${firstName} ${lastName}`.trim(),
      }),
    );

    return {
      success: true,
      data: safeUsers,
    };
  }
}

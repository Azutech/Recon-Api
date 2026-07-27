import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { hash, compare } from 'bcrypt';
import { Response } from 'express';
import { LoginDto } from './dto/user.dto';
import { IClientMeta } from 'src/common/decorators/client-meta.decorator';
import { JwtService } from 'src/guards/jwt/jwt.service';
import { UserRepository } from './repository/user.repository';
import { CompanyRepository } from '../companies/repository/company.repository';
import { MailService } from 'src/email/template/invite.template';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';

@Injectable()
export class UsersService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly companyRepository: CompanyRepository,
    private readonly userRepository: UserRepository,
    private readonly mailService: MailService,
    private readonly auditRepository: AuditRepository,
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

    res.cookie('refresh_token', tokens.refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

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

    res.cookie('refresh_token', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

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

    res.clearCookie('refresh_token');

    return {
      success: true,
      message: 'Logged out successfully',
    };
  }
}

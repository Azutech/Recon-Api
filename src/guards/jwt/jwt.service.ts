// src/modules/auth/jwt/jwt.service.ts
import { Injectable } from '@nestjs/common';
import { JwtService as NestJwtService } from '@nestjs/jwt';
import * as jwt from 'jsonwebtoken';

import { ConfigService } from '@nestjs/config';
import { IJwtPayload } from '../guard.interface';

// import { IJwtPayload } from '../../../common/interfaces/jwt-payload.interface';

@Injectable()
export class TokenService {
  private accessjwtSecret;
  private refreshjwtSecret;

  constructor(
    private readonly jwtService: NestJwtService,
    private readonly configService: ConfigService,
  ) {
    this.accessjwtSecret = this.configService.get('JWT_ACCESS_SECRET');
    this.refreshjwtSecret = this.configService.get('JWT_REFRESH_SECRET');
  }

  async signAccessToken(payload: Object): Promise<string> {

    const token = jwt.sign(payload, this.accessjwtSecret, {
      expiresIn: this.configService.get('JWT_ACCESS_EXPIRY') || '15m',
    });

    return token;
    // return this.jwtService.signAsync(payload, {
    //   secret: process.env.JWT_ACCESS_SECRET,
    //   expiresIn: process.env.JWT_ACCESS_EXPIRY ?? '15m',
    // });
  }

  async signRefreshToken(payload: Object): Promise<string> {
    const token = jwt.sign(payload, this.refreshjwtSecret, {
      expiresIn: this.configService.get('JWT_REFRESH_EXPIRY') || '7d',
    });
    return token;
  }

  async generateTokens(user: any): Promise<{
    accessToken: string;
    refreshToken: string;
  }> {
    const payload: IJwtPayload = {
      sub: user.id,
      email: user.email,
      companyId: user.companyId,
      role: user.role,
      isAdmin: user.isAdmin,
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.signAccessToken(payload),
      this.signRefreshToken(payload),
    ]);

    return { accessToken, refreshToken };
  }

  async verifyAccessToken(token: string): Promise<IJwtPayload> {
    return this.jwtService.verifyAsync(token, {
      secret: this.accessjwtSecret,
    });
  }

  async verifyRefreshToken(token: string): Promise<IJwtPayload> {
    return this.jwtService.verifyAsync(token, {
      secret: this.refreshjwtSecret,
    });
  }

  decodeToken(token: string): IJwtPayload {
    return this.jwtService.decode(token) as IJwtPayload;
  }
}

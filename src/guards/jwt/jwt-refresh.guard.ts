import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from './jwt.service';

@Injectable()
export class JwtRefreshGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    const refreshToken = request.cookies?.refresh_token;

    try {
      if (!refreshToken) {
        throw new UnauthorizedException('Refresh token missing');
      }

      const decoded = await this.jwtService.verifyRefreshToken(refreshToken);
      request.user = { ...decoded, refreshToken };

      return true;
    } catch (error: any) {
      if (error.name === 'TokenExpiredError') {
        throw new UnauthorizedException('Refresh token has expired');
      }

      throw new UnauthorizedException('Invalid refresh token');
    }
  }
}

// src/modules/auth/jwt/jwt.module.ts
import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtService } from './jwt.service';
import { JwtAuthGuard } from './jwt.guard';
import { JwtRefreshGuard } from './jwt-refresh.guard';

@Module({
  imports: [
    JwtModule.register({}),
  ],
  providers: [JwtService, JwtAuthGuard, JwtRefreshGuard],
  exports: [JwtService, JwtAuthGuard, JwtRefreshGuard],
})
export class CustomJwtModule {}

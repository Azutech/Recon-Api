// src/modules/auth/jwt/jwt.module.ts
import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JWTService } from './jwt.service';

@Global() // available everywhere without re-importing
@Module({
  imports: [
    JwtModule.register({}), // secrets handled per method in JWTService
  ],
  providers: [JWTService],
  exports: [JWTService],
})
export class JWTModule {}
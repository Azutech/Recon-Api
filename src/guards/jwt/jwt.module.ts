// src/modules/auth/jwt/jwt.module.ts
import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtService } from './jwt.service';

@Global() // available everywhere without re-importing
@Module({
  imports: [
    JwtModule.register({}), // secrets handled per method in JWTService
  ],
  providers: [JwtService],
  exports: [JwtService],
})
export class CustomJwtModule {}

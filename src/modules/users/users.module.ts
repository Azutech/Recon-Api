import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { CustomJwtModule } from 'src/guards/jwt/jwt.module';
import { UserRepository } from './repository/user.repository';
import { CompanyRepository } from '../companies/repository/company.repository';
import { EmailModule } from 'src/email/email.module';
import { PrismaService } from 'prisma/prisma.service';
import { UserinvitesRepository } from '../userinvites/repository/userinvites.repository';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import { EmailVerificationService } from './email-verification.service';

@Module({
  imports: [CustomJwtModule, EmailModule],
  controllers: [UsersController],
  providers: [
    UsersService,
    UserRepository,
    CompanyRepository,
    AuditRepository,
    UserinvitesRepository,
    PrismaService,
    EmailVerificationService,
  ],
})
export class UsersModule {}

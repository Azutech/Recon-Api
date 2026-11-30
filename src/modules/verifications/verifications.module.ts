import { Module } from '@nestjs/common';
import { VerificationsService } from './verifications.service';
import { VerificationsController } from './verifications.controller';
import { CompanyVerificationRepository } from './repository/verifications.repository';
import { HttpModule } from '@nestjs/axios';
import { PrismaService } from 'prisma/prisma.service';
import { CompanyRepository } from '../companies/repository/company.repository';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import { UserRepository } from '../users/repository/user.repository';
import { CustomJwtModule } from 'src/guards/jwt/jwt.module';

@Module({
  imports: [HttpModule, CustomJwtModule],
  controllers: [VerificationsController],
  providers: [
    VerificationsService,
    CompanyVerificationRepository,
    CompanyRepository,
    AuditRepository,
    PrismaService,
    UserRepository,
  ],
})
export class VerificationsModule {}

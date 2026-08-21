import { Module } from '@nestjs/common';
import { VerificationsService } from './verifications.service';
import { VerificationsController } from './verifications.controller';
import { CompanyVerificationRepository } from './repository/verifications.repository';
import { HttpModule } from '@nestjs/axios';
import { PrismaService } from 'prisma/prisma.service';
import { CompanyRepository } from '../companies/repository/company.repository';

@Module({
  imports: [HttpModule],
  controllers: [VerificationsController],
  providers: [
    VerificationsService,
    CompanyVerificationRepository,
    CompanyRepository,
    PrismaService,
  ],
})
export class VerificationsModule {}

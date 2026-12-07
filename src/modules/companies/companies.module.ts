import { Module } from '@nestjs/common';
import { CompaniesService } from './companies.service';
import { CompaniesController } from './companies.controller';
import { CompanyRepository } from './repository/company.repository';
import { UserRepository } from '../users/repository/user.repository';
import { PrismaService } from 'prisma/prisma.service';
import { EmailModule } from 'src/email/email.module';
import { EmailVerificationService } from '../users/email-verification.service';

@Module({
  imports: [EmailModule],
  controllers: [CompaniesController],
  providers: [
    CompaniesService,
    CompanyRepository,
    UserRepository,
    PrismaService,
    EmailVerificationService,
  ],
})
export class CompaniesModule {}

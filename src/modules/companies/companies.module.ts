import { Module } from '@nestjs/common';
import { CompaniesService } from './companies.service';
import { CompaniesController } from './companies.controller';
import { CompanyRepository } from './repository/company.repository';
import { UserRepository } from '../users/repository/user.repository';
import { PrismaService } from 'prisma/prisma.service';

@Module({
  imports: [],
  controllers: [CompaniesController],
  providers: [
    CompaniesService,
    CompanyRepository,
    UserRepository,
    PrismaService,
  ],
})
export class CompaniesModule {}

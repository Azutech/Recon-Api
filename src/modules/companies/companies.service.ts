import { Injectable } from '@nestjs/common';
import { CreateCompanyDto } from './dto/company.dto';
import { PrismaService } from 'prisma/prisma.service';
import { UserRepository } from '../users/repository/user.repository';

@Injectable()
export class CompaniesService {
  constructor (
    private readonly prisma: PrismaService,
    private readonly userRepository: UserRepository,

  ){}
  create(createCompanyDto: CreateCompanyDto) {
    return 'This action adds a new company';
  }

  findAll() {
    return `This action returns all companies`;
  }

  findOne(id: number) {
    return `This action returns a #${id} company`;
  }

  remove(id: number) {
    return `This action removes a #${id} company`;
  }
}

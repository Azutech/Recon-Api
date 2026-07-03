import { Injectable } from '@nestjs/common';
import { CreateCompanyDto } from './dto/company.dto';

@Injectable()
export class CompaniesService {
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

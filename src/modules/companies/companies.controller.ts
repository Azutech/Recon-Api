import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Res,
  HttpStatus,
} from '@nestjs/common';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dto/company.dto';
import { Response } from 'express';

@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Post('addCompany')
  async create(
    @Body() createCompanyDto: CreateCompanyDto,
    @Res() res: Response,
  ): Promise<Response> {
    const createcompany =
      await this.companiesService.addCompany(createCompanyDto);
    return res
      .status(HttpStatus.CREATED)
      .json({ msg: `Company created`, createcompany });
  }

  @Get()
  findAll() {
    return this.companiesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.companiesService.findOne(+id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.companiesService.remove(+id);
  }
}

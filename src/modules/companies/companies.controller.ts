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
  UseGuards,
} from '@nestjs/common';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dto/company.dto';
import { Response } from 'express';
import {
  ClientMeta,
  IClientMeta,
} from 'src/common/decorators/client-meta.decorator';
import { CompanyVerifiedGuard } from 'src/guards/company.guard';
import { JwtAuthGuard } from 'src/guards/jwt/jwt.guard';

@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @UseGuards(JwtAuthGuard, CompanyVerifiedGuard)
  @Post('addCompany')
  async create(
    @Body() createCompanyDto: CreateCompanyDto,
    @Res() res: Response,
    @ClientMeta() clientMeta: IClientMeta,
  ): Promise<Response> {
    const createcompany = await this.companiesService.addCompany(
      createCompanyDto,
      clientMeta,
    );
    return res
      .status(HttpStatus.CREATED)
      .json({ msg: `Company created`, createcompany });
  }
}

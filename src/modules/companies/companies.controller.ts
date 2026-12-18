import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Res,
  HttpStatus,
} from '@nestjs/common';
import { CompaniesService } from './companies.service';
import { THROTTLE } from '../../guards/throttle/limits';
import { CreateCompanyDto } from './dto/company.dto';
import { Response } from 'express';
import {
  ClientMeta,
  IClientMeta,
} from 'src/common/decorators/client-meta.decorator';

@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  // Public: the signup form checks the name on the company step.
  @THROTTLE.lookup
  @Get('name-available')
  async nameAvailable(@Query('name') name: string) {
    const available = await this.companiesService.isNameAvailable(name);
    return { success: true, data: { available } };
  }

  // Public: this is the signup endpoint (creates the company and its first admin).
  @THROTTLE.signup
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

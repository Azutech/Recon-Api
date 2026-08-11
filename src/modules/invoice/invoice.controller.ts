import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Res,
  Req,
  HttpStatus,
  UseInterceptors,
  UploadedFile,
  Query,
} from '@nestjs/common';
import { InvoiceService } from './invoice.service';
import { CreateInvoiceDto } from './dto/invoice.dto';
import { JwtAuthGuard } from '../../guards/jwt/jwt.guard';
import { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  ClientMeta,
  IClientMeta,
} from '../../common/decorators/client-meta.decorator';
import { csvMulterConfig } from '../../upload/common/config.multer';
import { FileInterceptor } from '@nestjs/platform-express';
csvMulterConfig;

@Controller('invoice')
export class InvoiceController {
  constructor(private readonly invoiceService: InvoiceService) {}

  @UseGuards(JwtAuthGuard)
  @Post('addInvoice')
  async create(
    @CurrentUser() user: any,
    @Res() res: Response,
    @Body() createInvoiceDto: CreateInvoiceDto,
    @ClientMeta() clientMeta: IClientMeta,
  ) {
    const invoice = await this.invoiceService.createInvoice(
      createInvoiceDto,
      user.companyId,
      user.id,
      clientMeta,
    );
    return res
      .status(HttpStatus.CREATED)
      .json({ message: 'Invoice created successfully', invoice });
  }

  @UseGuards(JwtAuthGuard)
  @Post('uploadInvoices')
  @UseInterceptors(FileInterceptor('file', csvMulterConfig))
  async uploadCsv(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: any,
    @ClientMeta() clientMeta: IClientMeta,
    @Res() res: Response,
  ) {
    const result = await this.invoiceService.uploadCsv(
      file,
      user.sub,
      clientMeta,
    );
    return res.status(HttpStatus.CREATED).json({
      success: true,
      message: `${result.created} invoices imported, ${result.skipped} duplicates skipped`,
      data: result,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Get('findInvoice')
  async findOne(
    @Query('id') id: string,
    @Res() res: Response,
  ) {
    const invoice = await this.invoiceService.findOne(id);
    return res.status(HttpStatus.OK).json({ msg: 'Invoice found', invoice });
  }

  @UseGuards(JwtAuthGuard)
  @Get('allInvoices')
  async findAll(
    @CurrentUser() user: any,
    @Res() res: Response,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    const invoices = await this.invoiceService.findAll(
      user.companyId,
      Number(page),
      Number(limit),
      status,
      search,
    );
    return res.status(HttpStatus.OK).json({ invoices });
  }
}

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
} from '@nestjs/common';
import { InvoiceService } from './invoice.service';
import { CreateInvoiceDto } from './dto/invoice.dto';
import { JwtAuthGuard } from 'src/guards/jwt/jwt.guard';
import { Response } from 'express';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { ClientMeta, IClientMeta } from 'src/common/decorators/client-meta.decorator';

@Controller('invoice')
export class InvoiceController {
  constructor(private readonly invoiceService: InvoiceService) {}

  @UseGuards(JwtAuthGuard)
  @Post('addInvoice')
  async create(
    @CurrentUser() req: any,
    @Res() res: Response,
    @Body() createInvoiceDto: CreateInvoiceDto,
       @ClientMeta() clientMeta: IClientMeta,
  ) {
    const invoice = await this.invoiceService.createInvoice(
      createInvoiceDto,
      req.user.companyId,
      req.user.id,
      clientMeta
    );
    return res
      .status(HttpStatus.CREATED)
      .json({ message: 'Invoice created successfully', invoice });
  }
}

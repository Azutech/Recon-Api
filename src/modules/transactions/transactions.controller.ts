import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ClientMeta,
  IClientMeta,
} from 'src/common/decorators/client-meta.decorator';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { IJwtPayload } from 'src/guards/guard.interface';
import { JwtAuthGuard } from 'src/guards/jwt/jwt.guard';
import { csvMulterConfig } from 'src/upload/common/config.multer';
import {
  CreateTransactionDto,
  ListTransactionsDto,
  TransactionSummaryDto,
} from './dto/transaction.dto';
import { TransactionsService } from './transactions.service';

// Every route is scoped to the caller's company from the JWT, never a request parameter.
@UseGuards(JwtAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly service: TransactionsService) {}

  @Get()
  list(@CurrentUser() user: IJwtPayload, @Query() q: ListTransactionsDto) {
    return this.service.list(user.companyId, q);
  }

  // Declared before ':id' so "summary" isn't read as an id.
  @Get('summary')
  async summary(
    @CurrentUser() user: IJwtPayload,
    @Query() q: TransactionSummaryDto,
  ) {
    return { data: await this.service.summary(user.companyId, q) };
  }

  @Get(':id')
  async findOne(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return { data: await this.service.findOne(user.companyId, id) };
  }

  @Post()
  async create(
    @Body() dto: CreateTransactionDto,
    @CurrentUser() user: IJwtPayload,
    @ClientMeta() meta: IClientMeta,
  ) {
    return { data: await this.service.create(dto, user, meta) };
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', csvMulterConfig))
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: IJwtPayload,
    @ClientMeta() meta: IClientMeta,
  ) {
    return { data: await this.service.importStatement(file, user, meta) };
  }
}

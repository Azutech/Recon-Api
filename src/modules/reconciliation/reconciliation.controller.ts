import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ClientMeta,
  IClientMeta,
} from 'src/common/decorators/client-meta.decorator';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { IJwtPayload } from 'src/guards/guard.interface';
import { JwtAuthGuard } from 'src/guards/jwt/jwt.guard';
import {
  AssignInvoiceDto,
  CandidatesDto,
  DecisionNoteDto,
  ListResultsDto,
  ReconciliationSummaryDto,
  RunReconciliationDto,
} from './dto/reconciliation.dto';
import { ReconciliationService } from './reconciliation.service';

// Every route is scoped to the caller's company from the JWT, never a request parameter.
@UseGuards(JwtAuthGuard)
@Controller('reconciliation')
export class ReconciliationController {
  constructor(private readonly service: ReconciliationService) {}

  /** Match every payment that has no result yet. */
  @Post('run')
  @HttpCode(200)
  async run(
    @Body() dto: RunReconciliationDto,
    @CurrentUser() user: IJwtPayload,
    @ClientMeta() meta: IClientMeta,
  ) {
    return { data: await this.service.run(dto, user, meta) };
  }

  @Get('summary')
  async summary(
    @CurrentUser() user: IJwtPayload,
    @Query() q: ReconciliationSummaryDto,
  ) {
    return { data: await this.service.summary(user.companyId, q) };
  }

  @Get('results')
  list(@CurrentUser() user: IJwtPayload, @Query() q: ListResultsDto) {
    return this.service.list(user.companyId, q);
  }

  @Get('results/:id')
  async findOne(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return { data: await this.service.findOne(user.companyId, id) };
  }

  /** Invoices to pick from for "Choose another invoice". */
  @Get('results/:id/candidates')
  async candidates(
    @CurrentUser() user: IJwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: CandidatesDto,
  ) {
    return { data: await this.service.candidates(user.companyId, id, q) };
  }

  @Post('results/:id/approve')
  @HttpCode(200)
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionNoteDto,
    @CurrentUser() user: IJwtPayload,
    @ClientMeta() meta: IClientMeta,
  ) {
    return { data: await this.service.approve(id, dto, user, meta) };
  }

  @Post('results/:id/assign')
  @HttpCode(200)
  async assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignInvoiceDto,
    @CurrentUser() user: IJwtPayload,
    @ClientMeta() meta: IClientMeta,
  ) {
    return { data: await this.service.assign(id, dto, user, meta) };
  }

  @Post('results/:id/dismiss')
  @HttpCode(200)
  async dismiss(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionNoteDto,
    @CurrentUser() user: IJwtPayload,
    @ClientMeta() meta: IClientMeta,
  ) {
    return { data: await this.service.dismiss(id, dto, user, meta) };
  }

  @Post('results/:id/reopen')
  @HttpCode(200)
  async reopen(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionNoteDto,
    @CurrentUser() user: IJwtPayload,
    @ClientMeta() meta: IClientMeta,
  ) {
    return { data: await this.service.reopen(id, dto, user, meta) };
  }
}

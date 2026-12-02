import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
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
  ConnectPaymentSourceDto,
  ProviderSchema,
} from './dto/payment-source.dto';
import { PaymentSourcesService } from './payment-sources.service';

// Every route is scoped to the signed-in user's own company (from the JWT), never a request parameter.
@UseGuards(JwtAuthGuard)
@Controller('payment-sources')
export class PaymentSourcesController {
  constructor(private readonly service: PaymentSourcesService) {}

  @Get()
  async list(@CurrentUser() user: IJwtPayload) {
    return { data: await this.service.list(user.companyId) };
  }

  @Post()
  async connect(
    @Body() dto: ConnectPaymentSourceDto,
    @CurrentUser() user: IJwtPayload,
    @ClientMeta() meta: IClientMeta,
  ) {
    return { data: await this.service.connect(dto, user, meta) };
  }

  @Delete(':provider')
  async remove(
    @Param('provider') provider: string,
    @CurrentUser() user: IJwtPayload,
    @ClientMeta() meta: IClientMeta,
  ) {
    return {
      data: await this.service.remove(
        ProviderSchema.parse(provider),
        user,
        meta,
      ),
    };
  }
}

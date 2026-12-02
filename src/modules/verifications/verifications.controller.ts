import {
  Controller,
  HttpStatus,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { VerificationsService } from './verifications.service';
import { Response } from 'express';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import {
  ClientMeta,
  IClientMeta,
} from 'src/common/decorators/client-meta.decorator';
import { JwtAuthGuard } from 'src/guards/jwt/jwt.guard';

@Controller('verifications')
export class VerificationsController {
  constructor(private readonly verificationsService: VerificationsService) {}

  @UseGuards(JwtAuthGuard)
  @Put('companies/verify')
  async verifyCompany(
    @CurrentUser() user: any,
    @Res() res: Response,
    @ClientMeta() clientMeta: IClientMeta,
    @Query('companyId') companyId: string,
  ) {
    const data = await this.verificationsService.updateCompanyVerification(
      companyId,
      user.sub,
      clientMeta,
    );
    res.status(HttpStatus.OK).json({
      message: 'Company verification updated successfully',
      data,
    });
  }
}

import { Controller, HttpStatus, Put, Query, Req, Res } from '@nestjs/common';
import { VerificationsService } from './verifications.service';
import { Response } from 'express';

@Controller('verifications')
export class VerificationsController {
  constructor(private readonly verificationsService: VerificationsService) {}

  @Put('companies/verify')
  async verifyCompany(
    @Req() req: any,
    @Res() res: Response,
    @Query('companyId') companyId: string,
  ) {
    const data =
      await this.verificationsService.updateCompanyVerification(companyId);
    res.status(HttpStatus.OK).json({
      message: 'Company verification updated successfully',
      data,
    });
  }
}

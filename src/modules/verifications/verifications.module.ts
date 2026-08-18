import { Module } from '@nestjs/common';
import { VerificationsService } from './verifications.service';
import { VerificationsController } from './verifications.controller';
import { CompanyVerificationRepository } from './repository/verifications.repository';

@Module({
  controllers: [VerificationsController],
  providers: [VerificationsService, CompanyVerificationRepository],
})
export class VerificationsModule {}

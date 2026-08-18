import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { CompanyVerificationRepository } from './repository/verifications.repository';

@Injectable()
export class VerificationsService {
  constructor(
    private readonly companyVerificationRepository: CompanyVerificationRepository,
    private readonly httpService: HttpService,
  ) {}

    async verifyCompany(companyId: string, verificationData: any) {
        const companyVerification = await this.companyVerificationRepository.findByCompanyId(companyId);
        if (!companyVerification) {
            throw new Error('Company verification not found');
        }
        // Perform verification logic here
    }

    async findCompanyVerification(companyId: string) {
        const companyVerification = await this.companyVerificationRepository.findByCompanyId(companyId);
        if (!companyVerification) {
            throw new Error('Company verification not found');
        }
        return companyVerification;
    }
}

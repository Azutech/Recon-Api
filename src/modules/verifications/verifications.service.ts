import { BadRequestException, Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { CompanyVerificationRepository } from './repository/verifications.repository';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { CompanyRepository } from '../companies/repository/company.repository';

@Injectable()
export class VerificationsService {
  constructor(
    private readonly companyVerificationRepository: CompanyVerificationRepository,
    private readonly companyRepository: CompanyRepository,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  async findCompanyVerification(companyId: string) {
    const companyVerification =
      await this.companyVerificationRepository.findByCompanyId(companyId);
    if (!companyVerification) {
      throw new Error('Company verification not found');
    }
    return companyVerification;
  }

  async updateCompanyVerification(companyId: string) {
    const companyVerification =
      await this.companyVerificationRepository.findByCompanyId(companyId);

    if (!companyVerification) {
      throw new BadRequestException('Company verification not found');
    }

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          'https://api.prembly.com/verification/cac/advance',
          {
            rc_number: companyVerification.cacNumber,
            company_type: 'RC',
            // company_name: companyVerification.companyName,
          },
          {
            headers: {
              'x-api-key': this.configService.get<string>('PREMBLY_API_KEY'),
              'Content-Type': 'application/json',
            },
          },
        ),
      );

      const premblyResponse = response.data;

      console.log('Prembly response:', premblyResponse);

      console.log('Prembly response status:', premblyResponse?.status);

      if (!premblyResponse?.status) {
        await this.companyVerificationRepository.updateCompanyVerification(
          companyId,
          {
            status: 'PENDING_REVIEW',
            reviewedAt: new Date(),
            reviewNote:
              premblyResponse?.detail ||
              'Automated CAC verification could not be completed.',
          },
        );

        throw new BadRequestException(
          'CAC verification requires manual review',
        );
      }

      await this.companyVerificationRepository.updateCompanyVerification(
        companyId,
        {
          status: 'VERIFIED',
          reviewedAt: new Date(),
          verifiedAt: new Date(),
          reviewNote: null,
        },
      );

      await this.companyRepository.update(companyId, {
        verified: true,
      });
    } catch (error: any) {
      // Don't overwrite our intentional manual-review error
      if (error instanceof BadRequestException) {
        throw error;
      }

      await this.companyVerificationRepository.updateCompanyVerification(
        companyId,
        {
          status: 'PENDING_REVIEW',
          reviewedAt: new Date(),
          reviewNote:
            error?.response?.data?.detail ||
            'CAC verification service could not verify the company.',
        },
      );

      throw new BadRequestException('CAC verification requires manual review');
    }
  }
}

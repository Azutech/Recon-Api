import { BadRequestException, Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { CompanyVerificationRepository } from './repository/verifications.repository';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class VerificationsService {
  constructor(
    private readonly companyVerificationRepository: CompanyVerificationRepository,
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

  async updateCompanyVerification(companyId: string, data: any) {
    const companyVerification =
      await this.companyVerificationRepository.findByCompanyId(companyId);
    if (!companyVerification) {
      throw new Error('Company verification not found');
    }

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          'https://api.prembly.com/verification/cac/advance',
          {
            rc_number: companyVerification.cacNumber,
            company_type: data.companyType ?? 'RC',
            company_name: data.companyName,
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

      if (!premblyResponse?.status) {
        throw new BadRequestException(
          premblyResponse?.detail || 'CAC verification failed',
        );
      }
    } catch (error: any) {
      throw new BadRequestException(
        error?.response?.data?.detail || 'CAC verification failed',
      );
    }

    const updatedCompanyVerification =
      await this.companyVerificationRepository.updateCompanyVerification(
        companyId,
        {
          status: 'VERIFIED',
        },
      );
    return updatedCompanyVerification;
  }
}

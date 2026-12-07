import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { IClientMeta } from 'src/common/decorators/client-meta.decorator';

import { CompanyVerificationRepository } from './repository/verifications.repository';
import { CompanyRepository } from '../companies/repository/company.repository';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import { PrismaService } from '../../../prisma/prisma.service';
import { UserRepository } from '../users/repository/user.repository';

@Injectable()
export class VerificationsService {
  constructor(
    private readonly prisma: PrismaService,

    private readonly companyVerificationRepository: CompanyVerificationRepository,

    private readonly companyRepository: CompanyRepository,

    private readonly auditRepository: AuditRepository,

    private readonly userRepository: UserRepository,

    private readonly httpService: HttpService,

    private readonly configService: ConfigService,
  ) {}

  async findCompanyVerification(companyId: string) {
    const companyVerification =
      await this.companyVerificationRepository.findByCompanyId(companyId);

    if (!companyVerification) {
      throw new NotFoundException('Company verification not found');
    }

    return companyVerification;
  }

  async updateCompanyVerification(
    companyId: string,
    userId: string,
    clientMeta: IClientMeta,
  ) {
    /**
     * ---------------------------------------------------------
     * 1. Check user exists
     * ---------------------------------------------------------
     */

    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    /**
     * ---------------------------------------------------------
     * 1. Get the existing verification record
     * ---------------------------------------------------------
     */

    const companyVerification =
      await this.companyVerificationRepository.findByCompanyId(companyId);

    if (!companyVerification) {
      throw new NotFoundException('Company verification not found');
    }

    // const company = await this.companyRepository.findById(companyVerification.companyId);

    /**
     * ---------------------------------------------------------
     * 2. Prevent unnecessary verification attempts
     * ---------------------------------------------------------
     */

    if (companyVerification.status === 'VERIFIED') {
      return {
        message: 'Company is already verified',
        verification: companyVerification,
      };
    }

    /**
     * ---------------------------------------------------------
     * 3. Call Prembly
     *
     * IMPORTANT:
     * This MUST stay outside the database transaction.
     * ---------------------------------------------------------
     */

    // Companies that verified with a TIN have no RC number, and the automatic
    // check only takes RC numbers, so they go straight to our team.
    if (!companyVerification.cacNumber) {
      return this.markForManualReview(
        companyId,
        user.id,
        companyVerification,
        clientMeta,
        {
          reason: 'NO_RC_NUMBER',
          reviewNote:
            'Signed up with a TIN certificate; review the TIN and certificate by hand.',
        },
      );
    }

    let premblyResponse: any;

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          'https://api.prembly.com/verification/cac/advance',
          {
            rc_number: companyVerification.cacNumber,
            company_type: 'RC',
          },
          {
            headers: {
              'x-api-key': this.configService.get<string>('PREMBLY_API_KEY'),

              'Content-Type': 'application/json',
            },
          },
        ),
      );

      premblyResponse = response.data;
    } catch (error: any) {
      /**
       * Prembly itself failed.
       *
       * We still update our DB to PENDING_REVIEW and
       * create an audit record atomically.
       */

      return this.markForManualReview(
        companyId,
        user.id,
        companyVerification,
        clientMeta,
        {
          reason: 'PREMBLY_SERVICE_ERROR',

          reviewNote:
            error?.response?.data?.detail ||
            'CAC verification service could not verify the company.',
        },
      );
    }

    /**
     * ---------------------------------------------------------
     * 4. Prembly responded, but verification failed
     * ---------------------------------------------------------
     */

    if (!premblyResponse?.status) {
      return this.markForManualReview(
        companyId,
        user.id,
        companyVerification,
        clientMeta,
        {
          reason: 'PREMBLY_VERIFICATION_FAILED',

          reviewNote:
            premblyResponse?.detail ||
            'Automated CAC verification could not be completed.',
        },
      );
    }

    /**
     * ---------------------------------------------------------
     * 5. Verification succeeded
     *
     * Everything below is one database transaction.
     * ---------------------------------------------------------
     */

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();

      /**
       * Snapshot BEFORE state.
       *
       * Only include fields relevant to the audit event.
       */
      const verificationBefore = {
        status: companyVerification.status,
        reviewedAt: companyVerification.reviewedAt,
        verifiedAt: companyVerification.verifiedAt,
        reviewNote: companyVerification.reviewNote,
      };

      /**
       * Update CompanyVerification
       */

      const verification =
        await this.companyVerificationRepository.updateCompanyVerificationT(
          companyId,
          {
            status: 'VERIFIED',
            reviewedAt: now,
            verifiedAt: now,
            reviewNote: null,
          },
          tx,
        );

      /**
       * Update Company
       */

      // const companyBefore = {
      //   verified: company.verified ?? false,
      // };

      const company = await this.companyRepository.updateT(
        companyId,
        {
          verified: true,
        },
        tx,
      );

      /**
       * Create audit trail for verification record
       */

      await this.auditRepository.createT(
        {
          companyId,

          userId: user.id,

          action: 'CAC_VERIFICATION',
          entity: 'CompanyVerification',
          entityId: verification.id,

          before: verificationBefore,

          after: {
            status: verification.status,
            reviewedAt: verification.reviewedAt,
            verifiedAt: verification.verifiedAt,
            reviewNote: verification.reviewNote,
          },

          ipAddress: clientMeta.ipAddress,
          userAgent: clientMeta.userAgent,
        },

        tx,
      );

      /**
       * Create audit trail for Company.verified
       */

      await this.auditRepository.createT(
        {
          companyId,

          userId: user.id,

          action: 'COMPANY_VERIFICATION_STATUS_CHANGED',
          entity: 'Company',
          entityId: companyId,

          before: null,

          after: {
            verified: company.verified,
          },

          ipAddress: clientMeta.ipAddress,
          userAgent: clientMeta.userAgent,
        },

        tx,
      );

      return {
        message: 'Company verified successfully',

        verification,

        company,
      };
    });
  }

  /**
   * ---------------------------------------------------------
   * Handle all cases where automated verification could not
   * be completed.
   * ---------------------------------------------------------
   */

  private async markForManualReview(
    companyId: string,
    userId: string,
    companyVerification: any,
    clientMeta: IClientMeta,
    failure: {
      reason: string;
      reviewNote: string;
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();

      /**
       * Snapshot BEFORE state.
       */

      const before = {
        status: companyVerification.status,
        reviewedAt: companyVerification.reviewedAt,
        verifiedAt: companyVerification.verifiedAt,
        reviewNote: companyVerification.reviewNote,
      };

      /**
       * Update verification status.
       */

      const verification =
        await this.companyVerificationRepository.updateCompanyVerificationT(
          companyId,
          {
            status: 'PENDING_REVIEW',
            reviewedAt: now,
            reviewNote: failure.reviewNote,
          },
          tx,
        );

      /**
       * Audit the change.
       */

      await this.auditRepository.createT(
        {
          companyId,

          userId: userId,

          action: 'CAC_VERIFICATION',
          entity: 'CompanyVerification',
          entityId: verification.id,

          before,

          after: {
            status: verification.status,
            reviewedAt: verification.reviewedAt,
            verifiedAt: verification.verifiedAt,
            reviewNote: verification.reviewNote,
          },

          ipAddress: clientMeta.ipAddress,
          userAgent: clientMeta.userAgent,
        },

        tx,
      );

      return {
        message: 'CAC verification requires manual review',

        requiresManualReview: true,

        verification,

        reason: failure.reason,
      };
    });
  }
}

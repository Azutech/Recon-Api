import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { CompanyVerification } from '../../../../generated/prisma/client';
import { PrismaTransaction } from '../../../../prisma/prisma-transaction';

@Injectable()
export class CompanyVerificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async addCompanyVerification(
    data: Prisma.CompanyVerificationUncheckedCreateInput,
  ): Promise<CompanyVerification> {
    return this.prisma.companyVerification.create({ data });
  }

  async findByCompanyId(
    companyId: string,
  ): Promise<CompanyVerification> | null {
    const companyVerification = await this.prisma.companyVerification.findFirst(
      {
        where: { companyId },
      },
    );
    return companyVerification;
  }

  async findById(id: string): Promise<CompanyVerification> | null {
    const companyVerification = await this.prisma.companyVerification.findFirst(
      {
        where: { id },
      },
    );
    return companyVerification;
  }

  async findAll(): Promise<CompanyVerification[]> {
    return this.prisma.companyVerification.findMany();
  }

  async updateCompanyVerification(
    companyId: string,
    data: Partial<CompanyVerification>,
  ): Promise<CompanyVerification> {
    return this.prisma.companyVerification.update({
      where: { companyId },
      data,
    });
  }

  async updateCompanyVerificationT(
    companyId: string,
    data: any,
    tx?: PrismaTransaction,
  ) {
    const db = tx ?? this.prisma;

    return db.companyVerification.update({
      where: {
        companyId,
      },
      data,
    });
  }
}

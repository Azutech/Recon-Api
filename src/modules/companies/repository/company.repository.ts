import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { Company } from '../../../../generated/prisma/client';
import { PrismaTransaction } from '../../../../prisma/prisma-transaction';

@Injectable()
export class CompanyRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.CompanyCreateInput) {
    return await this.prisma.company.create({ data });
  }
  // Case-insensitive, so "Acme Ltd" and "acme ltd" count as the same company.
  async findName(companyName: string) {
    return await this.prisma.company.findFirst({
      where: {
        companyName: { equals: companyName.trim(), mode: 'insensitive' },
      },
      select: { id: true },
    });
  }

  async findById(id: string) {
    return await this.prisma.company.findFirst({
      where: { id },
    });
  }

  async update(id: string, data: Partial<Company>): Promise<Company> {
    return await this.prisma.company.update({
      where: { id },
      data,
    });
  }

  async updateT(companyId: string, data: any, tx?: PrismaTransaction) {
    const db = tx ?? this.prisma;

    return db.company.update({
      where: {
        id: companyId,
      },
      data,
    });
  }
}

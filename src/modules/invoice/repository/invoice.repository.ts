// src/modules/invoices/repository/invoice.repository.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';

@Injectable()
export class InvoiceRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.InvoiceUncheckedCreateInput) {
    return this.prisma.invoice.create({ data });
  }

  async createMany(data: Prisma.InvoiceUncheckedCreateInput[]) {
    return this.prisma.invoice.createManyAndReturn({ data });
  }

  async findOne(id: string, companyId: string) {
    return this.prisma.invoice.findFirst({
      where: { id, companyId },
    });
  }

  async findByReference(reference: string, companyId: string) {
    return this.prisma.invoice.findFirst({
      where: { reference, companyId },
    });
  }

  async countByDateRange(companyId: string, start: Date, end: Date) {
    return this.prisma.invoice.count({
      where: {
        companyId,
        createdAt: { gte: start, lte: end },
      },
    });
  }

  async updateStatus(id: string, status: string) {
    return this.prisma.invoice.update({
      where: { id },
      data: { status: status as any },
    });
  }

  async delete(id: string, companyId: string) {
    return this.prisma.invoice.deleteMany({
      where: { id, companyId },
    });
  }

  async findAll(
    companyId: string,
    page: number,
    limit: number,
    status?: string,
    search?: string,
  ) {
    const skip = (page - 1) * limit;

    const where = {
      companyId,

      ...(status && {
        status: status as any,
      }),

      ...(search && {
        OR: [
          {
            vendorName: {
              contains: search,
              mode: 'insensitive' as const,
            },
          },
          {
            reference: {
              contains: search,
              mode: 'insensitive' as const,
            },
          },
          {
            category: {
              contains: search,
              mode: 'insensitive' as const,
            },
          },
          {
            currency: {
              contains: search,
              mode: 'insensitive' as const,
            },
          },
        ],
      }),
    };

    const [invoices, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          createdAt: 'desc',
        },
      }),

      this.prisma.invoice.count({
        where,
      }),
    ]);

    return {
      invoices,
      total,
    };
  }
}

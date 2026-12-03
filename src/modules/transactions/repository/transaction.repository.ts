// src/modules/transactions/repository/transaction.repository.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaTransaction } from '../../../../prisma/prisma-transaction';

/** What clients get back: the transaction, its match result and invoice. Never rawPayload. */
export const transactionView = {
  id: true,
  reference: true,
  narration: true,
  amount: true,
  currency: true,
  source: true,
  paidAt: true,
  createdAt: true,
  result: {
    select: {
      status: true,
      matchedBy: true,
      note: true,
      resolvedAt: true,
      invoice: { select: { id: true, reference: true, vendorName: true } },
    },
  },
} satisfies Prisma.TransactionSelect;

@Injectable()
export class TransactionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Runs fn in one database transaction; pass `tx` to the *T methods. */
  transaction<T>(fn: (tx: PrismaTransaction) => Promise<T>) {
    return this.prisma.$transaction(fn);
  }

  async findPage(
    where: Prisma.TransactionWhereInput,
    page: number,
    limit: number,
  ) {
    return Promise.all([
      this.prisma.transaction.findMany({
        where,
        select: transactionView,
        orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.transaction.count({ where }),
    ]);
  }

  async findOneForCompany(id: string, companyId: string) {
    return this.prisma.transaction.findFirst({
      where: { id, companyId },
      select: transactionView,
    });
  }

  async referenceExists(companyId: string, reference: string) {
    const found = await this.prisma.transaction.findFirst({
      where: { companyId, reference },
      select: { id: true },
    });
    return !!found;
  }

  /** Which of these references the company already has. */
  async existingReferences(companyId: string, references: string[]) {
    const rows = await this.prisma.transaction.findMany({
      where: { companyId, reference: { in: references } },
      select: { reference: true },
    });
    return new Set(rows.map((r) => r.reference));
  }

  async countManualSince(companyId: string, since: Date) {
    return this.prisma.transaction.count({
      where: { companyId, source: 'MANUAL', createdAt: { gte: since } },
    });
  }

  async totals(where: Prisma.TransactionWhereInput) {
    return this.prisma.transaction.aggregate({
      where,
      _count: true,
      _sum: { amount: true },
    });
  }

  async countBySource(where: Prisma.TransactionWhereInput) {
    return this.prisma.transaction.groupBy({
      by: ['source'],
      where,
      _count: true,
    });
  }

  async countResultsByStatus(
    companyId: string,
    where: Prisma.TransactionWhereInput,
  ) {
    return this.prisma.reconciliationResult.groupBy({
      by: ['status'],
      where: { companyId, transaction: where },
      _count: true,
    });
  }

  async countUnreconciled(where: Prisma.TransactionWhereInput) {
    return this.prisma.transaction.count({
      where: { ...where, result: { is: null } },
    });
  }

  async lastStatementImport(companyId: string) {
    return this.prisma.transaction.findFirst({
      where: { companyId, source: 'BANK_CSV' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
  }

  async createT(
    data: Prisma.TransactionUncheckedCreateInput,
    tx?: PrismaTransaction,
  ) {
    return (tx ?? this.prisma).transaction.create({
      data,
      select: transactionView,
    });
  }

  async createManyT(
    data: Prisma.TransactionCreateManyInput[],
    tx?: PrismaTransaction,
  ) {
    const { count } = await (tx ?? this.prisma).transaction.createMany({
      data,
    });
    return count;
  }
}

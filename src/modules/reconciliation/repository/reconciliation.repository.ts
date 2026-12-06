// src/modules/reconciliation/repository/reconciliation.repository.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaTransaction } from '../../../../prisma/prisma-transaction';

/** What clients get back for a result: the payment and the (suggested) invoice. */
export const resultView = {
  id: true,
  status: true,
  matchedBy: true,
  confidence: true,
  reason: true,
  flagged: true,
  note: true,
  resolvedAt: true,
  resolvedBy: true,
  createdAt: true,
  transaction: {
    select: {
      id: true,
      reference: true,
      narration: true,
      amount: true,
      currency: true,
      source: true,
      paidAt: true,
    },
  },
  invoice: {
    select: {
      id: true,
      reference: true,
      vendorName: true,
      category: true,
      amount: true,
      currency: true,
      dueDate: true,
      status: true,
    },
  },
} satisfies Prisma.ReconciliationResultSelect;

/** Invoices that may still receive a payment (status null means pending). */
export const openInvoice = {
  OR: [
    { status: null },
    { status: { in: ['PENDING', 'PARTIAL', 'UNMATCHED'] } },
  ],
} satisfies Prisma.InvoiceWhereInput;

/** Matches that count as payment towards an invoice. */
const confirmed = {
  flagged: false,
  status: { in: ['MATCHED', 'MANUALLY_RESOLVED'] },
} satisfies Prisma.ReconciliationResultWhereInput;

type Db = PrismaService | PrismaTransaction;

@Injectable()
export class ReconciliationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Runs fn in one database transaction; pass `tx` to the *T methods. */
  transaction<T>(fn: (tx: PrismaTransaction) => Promise<T>, timeout = 10_000) {
    return this.prisma.$transaction(fn, { timeout, maxWait: 10_000 });
  }

  // ── Matching inputs ────────────────────────────────────────────────

  async unreconciledTransactions(
    where: Prisma.TransactionWhereInput,
    take: number,
  ) {
    return this.prisma.transaction.findMany({
      where: { ...where, result: { is: null } },
      select: {
        id: true,
        reference: true,
        narration: true,
        amount: true,
        currency: true,
        paidAt: true,
      },
      orderBy: { paidAt: 'asc' },
      take,
    });
  }

  /** Every invoice, so a reference match on a paid one can be flagged as a duplicate. */
  async invoicesForMatching(companyId: string) {
    return this.prisma.invoice.findMany({
      where: { companyId },
      select: {
        id: true,
        reference: true,
        vendorName: true,
        amount: true,
        currency: true,
        dueDate: true,
      },
    });
  }

  /** invoiceId → amount paid by confirmed matches. */
  async paidByInvoice(
    companyId: string,
    invoiceIds?: string[],
    db: Db = this.prisma,
  ) {
    const rows = await db.reconciliationResult.findMany({
      where: {
        companyId,
        ...confirmed,
        invoiceId: invoiceIds ? { in: invoiceIds } : { not: null },
      },
      select: { invoiceId: true, transaction: { select: { amount: true } } },
    });
    const paid = new Map<string, number>();
    for (const r of rows) {
      if (!r.invoiceId || !r.transaction) continue;
      paid.set(
        r.invoiceId,
        (paid.get(r.invoiceId) ?? 0) + Number(r.transaction.amount),
      );
    }
    return paid;
  }

  // ── Reads ──────────────────────────────────────────────────────────

  async findPage(
    where: Prisma.ReconciliationResultWhereInput,
    page: number,
    limit: number,
  ) {
    return Promise.all([
      this.prisma.reconciliationResult.findMany({
        where,
        select: resultView,
        orderBy: [{ transaction: { paidAt: 'desc' } }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.reconciliationResult.count({ where }),
    ]);
  }

  async findOneForCompany(id: string, companyId: string, db: Db = this.prisma) {
    return db.reconciliationResult.findFirst({
      where: { id, companyId },
      select: resultView,
    });
  }

  /** Other payments linked to an invoice, for duplicate and part-payment context. */
  async paymentsForInvoice(
    invoiceId: string,
    companyId: string,
    excludeResultId: string,
  ) {
    return this.prisma.reconciliationResult.findMany({
      where: { invoiceId, companyId, id: { not: excludeResultId } },
      select: {
        id: true,
        status: true,
        flagged: true,
        transaction: {
          select: { id: true, reference: true, amount: true, paidAt: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findInvoiceForCompany(id: string, companyId: string) {
    return this.prisma.invoice.findFirst({
      where: { id, companyId },
      select: { id: true, currency: true },
    });
  }

  async openInvoices(where: Prisma.InvoiceWhereInput) {
    return this.prisma.invoice.findMany({
      where: { ...where, ...openInvoice },
      select: resultView.invoice.select,
      orderBy: { dueDate: 'asc' },
      take: 200,
    });
  }

  async countByState(
    transactionWhere: Prisma.TransactionWhereInput,
    companyId: string,
  ) {
    return this.prisma.reconciliationResult.groupBy({
      by: ['status', 'flagged'],
      where: { companyId, transaction: transactionWhere },
      _count: true,
    });
  }

  async countReviewByReason(
    transactionWhere: Prisma.TransactionWhereInput,
    companyId: string,
  ) {
    return this.prisma.reconciliationResult.groupBy({
      by: ['reason'],
      where: { companyId, flagged: true, transaction: transactionWhere },
      _count: true,
    });
  }

  async reviewAmount(transactionWhere: Prisma.TransactionWhereInput) {
    return this.prisma.transaction.aggregate({
      where: { ...transactionWhere, result: { is: { flagged: true } } },
      _sum: { amount: true },
    });
  }

  async transactionTotals(where: Prisma.TransactionWhereInput) {
    return Promise.all([
      this.prisma.transaction.aggregate({
        where,
        _count: true,
        _sum: { amount: true },
      }),
      this.prisma.transaction.count({
        where: { ...where, result: { is: null } },
      }),
    ]);
  }

  async lastRun(companyId: string) {
    return this.prisma.reconciliationResult.findFirst({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
  }

  // ── Writes ─────────────────────────────────────────────────────────

  /** Skips transactions that got a result meanwhile (transactionId is unique). */
  async createManyT(
    data: Prisma.ReconciliationResultCreateManyInput[],
    tx?: PrismaTransaction,
  ) {
    const { count } = await (tx ?? this.prisma).reconciliationResult.createMany(
      {
        data,
        skipDuplicates: true,
      },
    );
    return count;
  }

  async updateT(
    id: string,
    data: Prisma.ReconciliationResultUncheckedUpdateInput,
    tx?: PrismaTransaction,
  ) {
    await (tx ?? this.prisma).reconciliationResult.update({
      where: { id },
      data,
    });
  }

  async invoiceAmountsT(ids: string[], tx: PrismaTransaction) {
    return tx.invoice.findMany({
      where: { id: { in: ids } },
      select: { id: true, amount: true, status: true },
    });
  }

  async setInvoiceStatusT(id: string, status: string, tx: PrismaTransaction) {
    await tx.invoice.update({ where: { id }, data: { status } });
  }
}

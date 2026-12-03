import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma } from 'generated/prisma/client';
import { PrismaTransaction } from 'prisma/prisma-transaction';
import { IClientMeta } from 'src/common/decorators/client-meta.decorator';
import { IJwtPayload } from 'src/guards/guard.interface';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import {
  AssignInvoiceDto,
  CandidatesDto,
  DecisionNoteDto,
  ListResultsDto,
  ReconciliationSummaryDto,
  RunReconciliationDto,
} from './dto/reconciliation.dto';
import { invoiceStatus, matchTransactions } from './matcher';
import { ReconciliationRepository } from './repository/reconciliation.repository';

/** Payments matched per run; run again to continue past it. */
const MAX_PER_RUN = 5000;

const dateRange = (from?: string, to?: string) =>
  from || to
    ? {
        paidAt: {
          ...(from && { gte: new Date(from) }),
          ...(to && { lte: new Date(to) }),
        },
      }
    : {};

const STATE_FILTER: Record<string, Prisma.ReconciliationResultWhereInput> = {
  review: { flagged: true },
  matched: { flagged: false, status: 'MATCHED' },
  resolved: { flagged: false, status: 'MANUALLY_RESOLVED' },
  all: {},
};

type Result = NonNullable<
  Awaited<ReturnType<ReconciliationRepository['findOneForCompany']>>
>;

@Injectable()
export class ReconciliationService {
  constructor(
    private readonly results: ReconciliationRepository,
    private readonly audit: AuditRepository,
  ) {}

  // ── Matching ───────────────────────────────────────────────────────

  /** Matches every payment that has no result yet against the company's invoices. */
  async run(dto: RunReconciliationDto, user: IJwtPayload, meta: IClientMeta) {
    const { companyId } = user;
    const txns = await this.results.unreconciledTransactions(
      { companyId, ...dateRange(dto.from, dto.to) },
      MAX_PER_RUN,
    );
    if (txns.length === 0) {
      return {
        processed: 0,
        matched: 0,
        needsReview: 0,
        byReason: {},
        more: false,
      };
    }

    const [invoices, paid] = await Promise.all([
      this.results.invoicesForMatching(companyId),
      this.results.paidByInvoice(companyId),
    ]);
    const proposals = matchTransactions(
      txns.map((t) => ({ ...t, amount: Number(t.amount) })),
      invoices.map((i) => ({
        ...i,
        amount: Number(i.amount),
        paid: paid.get(i.id) ?? 0,
      })),
    );

    const touched = [
      ...new Set(
        proposals
          .filter((p) => !p.flagged && p.invoiceId)
          .map((p) => p.invoiceId!),
      ),
    ];
    const byReason: Record<string, number> = {};
    for (const p of proposals)
      if (p.reason) byReason[p.reason] = (byReason[p.reason] ?? 0) + 1;
    const matched = proposals.filter((p) => !p.flagged).length;

    const created = await this.results.transaction(async (tx) => {
      const count = await this.results.createManyT(
        proposals.map((p) => ({ ...p, companyId })),
        tx,
      );
      await this.syncInvoiceStatuses(companyId, touched, tx);
      await this.audit.createT(
        {
          companyId,
          userId: user.sub,
          action: 'RECONCILIATION_RUN',
          entity: 'ReconciliationResult',
          entityId: randomUUID(),
          after: {
            processed: count,
            matched,
            needsReview: count - matched,
            byReason,
            ...dto,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
      return count;
    }, 60_000);

    return {
      processed: created,
      matched,
      needsReview: proposals.length - matched,
      byReason,
      /** true when more unmatched payments are waiting; run again. */
      more: txns.length === MAX_PER_RUN,
    };
  }

  // ── Reads ──────────────────────────────────────────────────────────

  async summary(companyId: string, q: ReconciliationSummaryDto) {
    const where = { companyId, ...dateRange(q.from, q.to) };
    const [[totals, unreconciled], states, reasons, review, lastRun] =
      await Promise.all([
        this.results.transactionTotals(where),
        this.results.countByState(where, companyId),
        this.results.countReviewByReason(where, companyId),
        this.results.reviewAmount(where),
        this.results.lastRun(companyId),
      ]);

    const sum = (fn: (s: (typeof states)[number]) => boolean) =>
      states.filter(fn).reduce((n, s) => n + s._count, 0);
    const matched = sum((s) => !s.flagged && s.status === 'MATCHED');
    const resolved = sum((s) => !s.flagged && s.status === 'MANUALLY_RESOLVED');
    const needsReview = sum((s) => s.flagged);
    const checked = matched + resolved + needsReview;

    return {
      transactions: totals._count,
      totalAmount: (totals._sum.amount ?? 0).toString(),
      matched,
      resolved,
      needsReview,
      needsReviewAmount: (review._sum.amount ?? 0).toString(),
      unreconciled,
      /** Share of checked payments that are settled (auto or by a person); null before any run. */
      matchRate: checked
        ? Math.round(((matched + resolved) / checked) * 1000) / 1000
        : null,
      byReason: Object.fromEntries(
        reasons.filter((r) => r.reason).map((r) => [r.reason, r._count]),
      ),
      lastRunAt: lastRun?.createdAt ?? null,
    };
  }

  async list(companyId: string, q: ListResultsDto) {
    const where: Prisma.ReconciliationResultWhereInput = {
      companyId,
      ...STATE_FILTER[q.state],
      ...(q.reason && { reason: q.reason }),
      transaction: {
        ...dateRange(q.from, q.to),
        ...(q.search && {
          OR: [
            { reference: { contains: q.search, mode: 'insensitive' } },
            { narration: { contains: q.search, mode: 'insensitive' } },
          ],
        }),
      },
    };
    const [rows, total] = await this.results.findPage(where, q.page, q.limit);
    const totalPages = Math.ceil(total / q.limit);
    return {
      data: await this.withPaid(companyId, rows),
      pagination: {
        page: q.page,
        limit: q.limit,
        total,
        totalPages,
        hasNextPage: q.page < totalPages,
        hasPreviousPage: q.page > 1,
      },
    };
  }

  async findOne(companyId: string, id: string) {
    const result = await this.get(companyId, id);
    const [withPaid] = await this.withPaid(companyId, [result]);
    const otherPayments = result.invoice
      ? await this.results.paymentsForInvoice(result.invoice.id, companyId, id)
      : [];
    return { ...withPaid, otherPayments };
  }

  /** Open invoices that could fit this payment, closest amount first. */
  async candidates(companyId: string, id: string, q: CandidatesDto) {
    const result = await this.get(companyId, id);
    const txn = result.transaction;
    if (!txn) throw new BadRequestException('This result has no payment');

    const invoices = await this.results.openInvoices({
      companyId,
      currency: txn.currency,
      ...(q.search && {
        AND: [
          {
            OR: [
              { reference: { contains: q.search, mode: 'insensitive' } },
              { vendorName: { contains: q.search, mode: 'insensitive' } },
            ],
          },
        ],
      }),
    });
    const paid = await this.results.paidByInvoice(
      companyId,
      invoices.map((i) => i.id),
    );
    const amount = Number(txn.amount);
    const paidAt = txn.paidAt.getTime();

    return invoices
      .map((i) => {
        const outstanding = Number(i.amount) - (paid.get(i.id) ?? 0);
        return {
          ...i,
          paid: (paid.get(i.id) ?? 0).toFixed(2),
          outstanding: outstanding.toFixed(2),
          gap: Math.abs(outstanding - amount),
        };
      })
      .sort(
        (a, b) =>
          a.gap - b.gap ||
          Math.abs(a.dueDate.getTime() - paidAt) -
            Math.abs(b.dueDate.getTime() - paidAt),
      )
      .slice(0, 10)
      .map(({ gap, ...i }) => ({ ...i, amountFits: gap < 0.005 }));
  }

  // ── Decisions ──────────────────────────────────────────────────────

  /** Accept the suggested invoice. */
  approve(
    id: string,
    dto: DecisionNoteDto,
    user: IJwtPayload,
    meta: IClientMeta,
  ) {
    return this.decide(id, user, meta, 'RECONCILIATION_APPROVE', (r) => {
      if (!r.flagged)
        throw new ConflictException('This payment is not waiting for review');
      if (!r.invoice)
        throw new BadRequestException(
          'There is no suggested invoice to approve. Choose one instead.',
        );
      return {
        status: 'MANUALLY_RESOLVED',
        flagged: false,
        note: dto.note ?? r.note,
      };
    });
  }

  /** Match to a different invoice, or correct an earlier match. */
  async assign(
    id: string,
    dto: AssignInvoiceDto,
    user: IJwtPayload,
    meta: IClientMeta,
  ) {
    const invoice = await this.results.findInvoiceForCompany(
      dto.invoiceId,
      user.companyId,
    );
    if (!invoice) throw new NotFoundException('Invoice not found');
    return this.decide(id, user, meta, 'RECONCILIATION_ASSIGN', (r) => {
      if (r.transaction && r.transaction.currency !== invoice.currency) {
        throw new BadRequestException(
          `The payment is in ${r.transaction.currency} but the invoice is in ${invoice.currency}`,
        );
      }
      return {
        invoiceId: invoice.id,
        status: 'MANUALLY_RESOLVED',
        matchedBy: 'MANUAL',
        confidence: null,
        flagged: false,
        note: dto.note ?? null,
      };
    });
  }

  /** The payment isn't for an invoice (salary, refund, bank charge…). */
  dismiss(
    id: string,
    dto: DecisionNoteDto,
    user: IJwtPayload,
    meta: IClientMeta,
  ) {
    return this.decide(id, user, meta, 'RECONCILIATION_DISMISS', () => ({
      invoiceId: null,
      status: 'MANUALLY_RESOLVED',
      matchedBy: null,
      confidence: null,
      flagged: false,
      note: dto.note ?? 'Marked as not related to an invoice.',
    }));
  }

  /** Undo a decision or automatic match and send it back to review. */
  reopen(
    id: string,
    dto: DecisionNoteDto,
    user: IJwtPayload,
    meta: IClientMeta,
  ) {
    return this.decide(id, user, meta, 'RECONCILIATION_REOPEN', (r) => {
      if (r.flagged)
        throw new ConflictException(
          'This payment is already waiting for review',
        );
      return {
        status: 'UNMATCHED',
        flagged: true,
        reason: r.invoice ? 'REOPENED' : 'NO_INVOICE',
        note: dto.note ?? r.note,
        resolvedAt: null,
        resolvedBy: null,
      };
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────

  private async get(companyId: string, id: string) {
    // Scoped by company so one tenant can never read another's results.
    const result = await this.results.findOneForCompany(id, companyId);
    if (!result) throw new NotFoundException('Reconciliation result not found');
    return result;
  }

  private async decide(
    id: string,
    user: IJwtPayload,
    meta: IClientMeta,
    action: string,
    change: (r: Result) => Prisma.ReconciliationResultUncheckedUpdateInput,
  ) {
    return this.results.transaction(async (tx) => {
      const before = await this.results.findOneForCompany(
        id,
        user.companyId,
        tx,
      );
      if (!before)
        throw new NotFoundException('Reconciliation result not found');

      const data = change(before);
      const resolving = data.flagged === false;
      await this.results.updateT(
        id,
        {
          ...data,
          ...(resolving && { resolvedAt: new Date(), resolvedBy: user.sub }),
        },
        tx,
      );

      const invoiceIds = [
        before.invoice?.id,
        typeof data.invoiceId === 'string' ? data.invoiceId : undefined,
      ].filter((v): v is string => !!v);
      await this.syncInvoiceStatuses(
        user.companyId,
        [...new Set(invoiceIds)],
        tx,
      );

      const after = await this.results.findOneForCompany(
        id,
        user.companyId,
        tx,
      );
      await this.audit.createT(
        {
          companyId: user.companyId,
          userId: user.sub,
          action,
          entity: 'ReconciliationResult',
          entityId: id,
          before: {
            status: before.status,
            invoiceId: before.invoice?.id ?? null,
            flagged: before.flagged,
          },
          after: {
            status: after!.status,
            invoiceId: after!.invoice?.id ?? null,
            flagged: after!.flagged,
            note: after!.note,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
      return after!;
    });
  }

  /** Sets each invoice's status from what confirmed matches have paid. */
  private async syncInvoiceStatuses(
    companyId: string,
    ids: string[],
    tx: PrismaTransaction,
  ) {
    if (ids.length === 0) return;
    const [paid, invoices] = await Promise.all([
      this.results.paidByInvoice(companyId, ids, tx),
      this.results.invoiceAmountsT(ids, tx),
    ]);
    for (const inv of invoices) {
      const status = invoiceStatus(Number(inv.amount), paid.get(inv.id) ?? 0);
      if ((inv.status ?? 'PENDING') !== status) {
        await this.results.setInvoiceStatusT(inv.id, status, tx);
      }
    }
  }

  /** Adds paid and outstanding to each result's invoice. */
  private async withPaid<
    T extends { invoice: { id: string; amount: Prisma.Decimal } | null },
  >(companyId: string, rows: T[]) {
    const ids = [
      ...new Set(rows.flatMap((r) => (r.invoice ? [r.invoice.id] : []))),
    ];
    const paid = ids.length
      ? await this.results.paidByInvoice(companyId, ids)
      : new Map<string, number>();
    return rows.map((r) => {
      if (!r.invoice) return r;
      const p = paid.get(r.invoice.id) ?? 0;
      return {
        ...r,
        invoice: {
          ...r.invoice,
          paid: p.toFixed(2),
          outstanding: Math.max(Number(r.invoice.amount) - p, 0).toFixed(2),
        },
      };
    });
  }
}

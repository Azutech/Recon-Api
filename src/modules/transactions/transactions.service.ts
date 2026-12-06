import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { format } from 'date-fns';
import { Prisma } from 'generated/prisma/client';
import { IClientMeta } from 'src/common/decorators/client-meta.decorator';
import { IJwtPayload } from 'src/guards/guard.interface';
import { CsvParserService } from 'src/upload/csv-parser.service';
import { AuditRepository } from '../audit-trail/repository/audit-trail.repository';
import { TransactionRepository } from './repository/transaction.repository';
import { UploadService } from 'src/upload/upload.service';
import {
  CreateTransactionDto,
  ListTransactionsDto,
  TransactionSummaryDto,
} from './dto/transaction.dto';

const MAX_ROWS = 5000;
const MAX_REPORTED_ERRORS = 20;

/** Accepts "1,250,000.00", "₦1250000", "NGN 1250000". */
const parseAmount = (raw: string) =>
  Number(String(raw ?? '').replace(/[₦,\s]|NGN/gi, ''));

const dateRange = (from?: string, to?: string) =>
  from || to
    ? {
        paidAt: {
          ...(from && { gte: new Date(from) }),
          ...(to && { lte: new Date(to) }),
        },
      }
    : {};

@Injectable()
export class TransactionsService {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly audit: AuditRepository,
    private readonly csv: CsvParserService,
    private readonly uploads: UploadService,
  ) {}

  async list(companyId: string, q: ListTransactionsDto) {
    const where: Prisma.TransactionWhereInput = {
      companyId,
      ...(q.source && { source: q.source }),
      ...(q.result &&
        (q.result === 'UNRECONCILED'
          ? { result: { is: null } }
          : { result: { is: { status: q.result } } })),
      ...(q.search && {
        OR: [
          { reference: { contains: q.search, mode: 'insensitive' } },
          { narration: { contains: q.search, mode: 'insensitive' } },
        ],
      }),
      ...dateRange(q.from, q.to),
    };

    const [data, total] = await this.transactions.findPage(
      where,
      q.page,
      q.limit,
    );

    const totalPages = Math.ceil(total / q.limit);
    return {
      data,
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
    // Scoped by company so one tenant can never read another's transaction.
    const txn = await this.transactions.findOneForCompany(id, companyId);
    if (!txn) throw new NotFoundException('Transaction not found');
    return txn;
  }

  async summary(companyId: string, q: TransactionSummaryDto) {
    const where = { companyId, ...dateRange(q.from, q.to) };
    const [totals, bySource, byResult, unreconciled, lastImport] =
      await Promise.all([
        this.transactions.totals(where),
        this.transactions.countBySource(where),
        this.transactions.countResultsByStatus(companyId, where),
        this.transactions.countUnreconciled(where),
        this.transactions.lastStatementImport(companyId),
      ]);

    const count = (s: string) =>
      byResult.find((r) => r.status === s)?._count ?? 0;
    return {
      count: totals._count,
      totalAmount: (totals._sum.amount ?? 0).toString(),
      matched: count('MATCHED') + count('MANUALLY_RESOLVED'),
      needsAttention:
        count('PARTIAL') + count('DUPLICATE') + count('UNMATCHED'),
      unreconciled,
      bySource: Object.fromEntries(bySource.map((s) => [s.source, s._count])),
      lastImportedAt: lastImport?.createdAt ?? null,
    };
  }

  async create(
    dto: CreateTransactionDto,
    user: IJwtPayload,
    meta: IClientMeta,
  ) {
    const reference =
      dto.reference ?? (await this.nextManualReference(user.companyId));
    if (await this.transactions.referenceExists(user.companyId, reference)) {
      throw new BadRequestException(
        `A transaction with reference ${reference} already exists`,
      );
    }

    return this.transactions.transaction(async (tx) => {
      const txn = await this.transactions.createT(
        {
          companyId: user.companyId,
          reference,
          amount: dto.amount,
          currency: dto.currency,
          source: 'MANUAL',
          paidAt: new Date(dto.paidAt),
          narration: dto.narration,
        },
        tx,
      );
      await this.audit.createT(
        {
          companyId: user.companyId,
          userId: user.sub,
          action: 'CREATE',
          entity: 'Transaction',
          entityId: txn.id,
          after: { reference, amount: dto.amount, source: 'MANUAL' },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
      return txn;
    });
  }

  /**
   * Imports a bank statement CSV (columns: reference, amount, currency, paidAt, optional narration).
   * Bad rows are reported, not fatal; references already stored, or repeated in the file, are skipped.
   */
  async importStatement(
    file: Express.Multer.File,
    user: IJwtPayload,
    meta: IClientMeta,
  ) {
    if (!file) throw new BadRequestException('No file provided');
    const rows = await this.csv.parseTransactionCsv(file);
    if (rows.length === 0) throw new BadRequestException('CSV file is empty');
    if (rows.length > MAX_ROWS) {
      throw new BadRequestException(
        `CSV cannot exceed ${MAX_ROWS} rows per upload`,
      );
    }

    const invalid: { line: number; reason: string }[] = [];
    const valid: Prisma.TransactionCreateManyInput[] = [];
    const seen = new Set<string>();
    let repeatedInFile = 0;

    rows.forEach((row, i) => {
      const line = i + 2; // +1 for the header row, +1 for 1-based lines
      const reference = String(row.reference ?? '').trim();
      const amount = parseAmount(row.amount);
      const paidAt = new Date(row.paidAt);
      const reason = !reference
        ? 'missing reference'
        : !Number.isFinite(amount) || amount <= 0
          ? `amount "${row.amount}" isn't a positive number`
          : isNaN(paidAt.getTime())
            ? `paidAt "${row.paidAt}" isn't a date`
            : null;
      if (reason) return void invalid.push({ line, reason });
      if (seen.has(reference)) return void repeatedInFile++;
      seen.add(reference);
      valid.push({
        companyId: user.companyId,
        reference,
        amount,
        currency: (row.currency || 'NGN').trim().toUpperCase(),
        source: 'BANK_CSV',
        paidAt,
        narration: row.narration?.trim() || null,
        rawPayload: { ...row },
      });
    });

    const already = await this.transactions.existingReferences(user.companyId, [
      ...seen,
    ]);
    const fresh = valid.filter((v) => !already.has(v.reference));

    // Keep the original file for the audit trail, as invoice imports do.
    const { url, key } = await this.uploads.uploadFile(file, {
      folder: 'transactions',
    });

    const created = await this.transactions.transaction(async (tx) => {
      const count = await this.transactions.createManyT(fresh, tx);
      await this.audit.createT(
        {
          companyId: user.companyId,
          userId: user.sub,
          action: 'TRANSACTIONS_CSV_UPLOAD',
          entity: 'Transaction',
          entityId: key,
          after: {
            fileUrl: url,
            totalRows: rows.length,
            created: count,
            duplicatesSkipped: already.size + repeatedInFile,
            invalidRows: invalid.length,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
      return count;
    });

    return {
      total: rows.length,
      created,
      skipped: already.size + repeatedInFile,
      invalid: invalid.slice(0, MAX_REPORTED_ERRORS),
      invalidCount: invalid.length,
    };
  }

  private async nextManualReference(companyId: string) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const today = await this.transactions.countManualSince(companyId, start);
    return `MAN-${format(new Date(), 'yyyyMMdd')}-${String(today + 1).padStart(3, '0')}`;
  }
}

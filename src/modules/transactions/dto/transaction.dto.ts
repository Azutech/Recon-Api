import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const SOURCES = [
  'PAYSTACK',
  'FLUTTERWAVE',
  'BANK_CSV',
  'MANUAL',
] as const;
/** ReconStatus values, plus UNRECONCILED for transactions with no result yet. */
export const RESULTS = [
  'MATCHED',
  'PARTIAL',
  'DUPLICATE',
  'UNMATCHED',
  'MANUALLY_RESOLVED',
  'UNRECONCILED',
] as const;

const isoDate = z.string().refine((v) => !isNaN(Date.parse(v)), 'Invalid date');

const ListTransactionsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  source: z.enum(SOURCES).optional(),
  result: z.enum(RESULTS).optional(),
  search: z.string().trim().max(100).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});
export class ListTransactionsDto extends createZodDto(ListTransactionsSchema) {}

const SummarySchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
});
export class TransactionSummaryDto extends createZodDto(SummarySchema) {}

const CreateTransactionSchema = z.object({
  /** Optional: generated as MAN-YYYYMMDD-NNN when left out. */
  reference: z.string().trim().min(1).max(100).optional(),
  amount: z
    .union([z.string(), z.number()])
    .transform((v) => Number(v))
    .refine((v) => Number.isFinite(v) && v > 0, 'Amount must be more than 0'),
  currency: z.string().trim().length(3).default('NGN'),
  paidAt: isoDate,
  narration: z.string().trim().max(300).optional(),
});
export class CreateTransactionDto extends createZodDto(
  CreateTransactionSchema,
) {}

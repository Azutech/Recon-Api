import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { REASONS } from '../matcher';

const isoDate = z.string().refine((v) => !isNaN(Date.parse(v)), 'Invalid date');
const note = z.string().trim().max(500).optional();

const RunSchema = z.object({
  /** Only match payments made in this window. Both optional. */
  from: isoDate.optional(),
  to: isoDate.optional(),
});
export class RunReconciliationDto extends createZodDto(RunSchema) {}

/** review = waiting on a person; matched = matched automatically; resolved = decided by a person. */
export const STATES = ['review', 'matched', 'resolved', 'all'] as const;

const ListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  state: z.enum(STATES).default('review'),
  reason: z.enum(REASONS).optional(),
  search: z.string().trim().max(100).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});
export class ListResultsDto extends createZodDto(ListSchema) {}

const SummarySchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
});
export class ReconciliationSummaryDto extends createZodDto(SummarySchema) {}

const CandidatesSchema = z.object({
  search: z.string().trim().max(100).optional(),
});
export class CandidatesDto extends createZodDto(CandidatesSchema) {}

const NoteSchema = z.object({ note });
export class DecisionNoteDto extends createZodDto(NoteSchema) {}

const AssignSchema = z.object({
  invoiceId: z.string().uuid(),
  note,
});
export class AssignInvoiceDto extends createZodDto(AssignSchema) {}

// Pure matching rules: no database access, so they can be unit tested.
//
// Status meanings (the transactions page and summary rely on these):
//   MATCHED           — matched automatically, nothing to review
//   PARTIAL / DUPLICATE / UNMATCHED — flagged; a person must decide
//   MANUALLY_RESOLVED — a person approved, reassigned or dismissed it

export const REASONS = [
  'PARTIAL_PAYMENT',
  'POSSIBLE_DUPLICATE',
  'AMOUNT_DIFFERS',
  'CONFIRM_PAYEE',
  'MULTIPLE_INVOICES',
  'NO_INVOICE',
  'REOPENED',
] as const;
export type Reason = (typeof REASONS)[number];

export type MatchStatus = 'MATCHED' | 'PARTIAL' | 'DUPLICATE' | 'UNMATCHED';

export interface MatchTxn {
  id: string;
  reference: string;
  narration: string | null;
  amount: number;
  currency: string;
  paidAt: Date;
}

export interface MatchInvoice {
  id: string;
  reference: string;
  vendorName: string;
  amount: number;
  currency: string;
  dueDate: Date;
  /** Already paid by confirmed (unflagged) matches. */
  paid: number;
}

export interface Proposal {
  transactionId: string;
  invoiceId: string | null;
  status: MatchStatus;
  matchedBy: 'EXACT_REFERENCE' | 'AMOUNT_DATE' | null;
  confidence: number | null;
  flagged: boolean;
  reason: Reason | null;
  note: string;
}

const CENT = 0.005;
const DATE_WINDOW_DAYS = 30;
const DAY = 86_400_000;
// Words too common in vendor names to say anything about the payee.
const STOP_WORDS = new Set([
  'LTD',
  'LIMITED',
  'PLC',
  'AND',
  'THE',
  'SERVICES',
  'SERVICE',
  'ENTERPRISES',
  'ENTERPRISE',
  'ENT',
  'NIGERIA',
  'NIG',
  'COMPANY',
  'GLOBAL',
  'INTERNATIONAL',
  'VENTURES',
  'GROUP',
  'SUPPLY',
  'SUPPLIES',
]);

export const money = (n: number, currency = 'NGN') =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(n);

const upper = (s: string | null | undefined) => (s ?? '').toUpperCase();
const alnum = (s: string) => upper(s).replace(/[^A-Z0-9]/g, '');

/**
 * Regex for an invoice reference inside free text. Separators are optional
 * between characters, so INV-0398 matches "INV0398" and "INV 0398", but not
 * "INV03981" or "XINV0398".
 */
export function referencePattern(reference: string): RegExp | null {
  const chars = alnum(reference);
  // Too short or digits only: would match unrelated numbers in narrations.
  if (chars.length < 4 || !/[A-Z]/.test(chars) || !/\d/.test(chars)) {
    return chars.length >= 6 && /^\d+$/.test(chars)
      ? new RegExp(`(?<![0-9])${chars}(?![0-9])`)
      : null;
  }
  return new RegExp(
    `(?<![A-Z0-9])${chars.split('').join('[^A-Z0-9]?')}(?![0-9])`,
  );
}

export function payeeMentioned(vendorName: string, text: string) {
  const words = upper(vendorName)
    .split(/[^A-Z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  const hay = upper(text);
  return words.length > 0 && words.some((w) => hay.includes(w));
}

/**
 * Proposes one result per transaction. Transactions are matched oldest first,
 * and automatic matches count towards the invoice's paid total, so a second
 * payment of the same invoice in the same run is seen as a duplicate.
 */
export function matchTransactions(
  txns: MatchTxn[],
  invoices: MatchInvoice[],
): Proposal[] {
  const inv = invoices.map((i) => ({
    ...i,
    pattern: referencePattern(i.reference),
  }));
  const sorted = [...txns].sort(
    (a, b) => a.paidAt.getTime() - b.paidAt.getTime(),
  );

  return sorted.map((t) => {
    const text = `${t.reference} ${t.narration ?? ''}`;
    const hay = upper(text);
    const sameCurrency = inv.filter((i) => i.currency === t.currency);
    const base = { transactionId: t.id };

    // 1. The invoice reference appears in the payment reference or narration.
    const byRef = sameCurrency
      .filter((i) => i.pattern?.test(hay))
      .sort((a, b) => alnum(b.reference).length - alnum(a.reference).length);
    if (byRef.length > 0) {
      const i = byRef[0];
      const remaining = i.amount - i.paid;
      const ref = i.reference;

      if (remaining <= CENT) {
        return {
          ...base,
          invoiceId: i.id,
          status: 'DUPLICATE',
          matchedBy: 'EXACT_REFERENCE',
          confidence: 88,
          flagged: true,
          reason: 'POSSIBLE_DUPLICATE',
          note: `${ref} is already paid in full. This may be a second payment for the same invoice.`,
        } satisfies Proposal;
      }
      if (Math.abs(t.amount - remaining) <= CENT) {
        i.paid += t.amount;
        return {
          ...base,
          invoiceId: i.id,
          status: 'MATCHED',
          matchedBy: 'EXACT_REFERENCE',
          confidence: 99,
          flagged: false,
          reason: null,
          note: `Reference ${ref} found in the payment and the amount is exact.`,
        } satisfies Proposal;
      }
      if (t.amount < remaining) {
        const left = remaining - t.amount;
        const small = left / i.amount < 0.01;
        return {
          ...base,
          invoiceId: i.id,
          status: 'PARTIAL',
          matchedBy: 'EXACT_REFERENCE',
          confidence: small ? 81 : 90,
          flagged: true,
          reason: small ? 'AMOUNT_DIFFERS' : 'PARTIAL_PAYMENT',
          note: small
            ? `Short by ${money(left, t.currency)}. Approving matches it; ${ref} stays part-paid until the rest is paid.`
            : `This payment covers ${Math.round((t.amount / remaining) * 100)}% of what's owed on ${ref}. Approving marks it part-paid, with ${money(left, t.currency)} still to pay.`,
        } satisfies Proposal;
      }
      return {
        ...base,
        invoiceId: i.id,
        status: 'UNMATCHED',
        matchedBy: 'EXACT_REFERENCE',
        confidence: 80,
        flagged: true,
        reason: 'AMOUNT_DIFFERS',
        note: `This payment is ${money(t.amount - remaining, t.currency)} more than what's owed on ${ref}.`,
      } satisfies Proposal;
    }

    // 2. Same amount as an open invoice, paid near its due date.
    const byAmount = sameCurrency.filter(
      (i) =>
        Math.abs(i.amount - i.paid - t.amount) <= CENT &&
        Math.abs(t.paidAt.getTime() - i.dueDate.getTime()) <=
          DATE_WINDOW_DAYS * DAY,
    );
    const named = byAmount.filter((i) => payeeMentioned(i.vendorName, text));

    if (byAmount.length === 1 && named.length === 1) {
      const i = named[0];
      i.paid += t.amount;
      return {
        ...base,
        invoiceId: i.id,
        status: 'MATCHED',
        matchedBy: 'AMOUNT_DATE',
        confidence: 95,
        flagged: false,
        reason: null,
        note: `Amount, date and payee fit ${i.reference}.`,
      } satisfies Proposal;
    }
    if (byAmount.length === 1 || named.length === 1) {
      const i = named[0] ?? byAmount[0];
      return {
        ...base,
        invoiceId: i.id,
        status: 'UNMATCHED',
        matchedBy: 'AMOUNT_DATE',
        confidence: named.length === 1 ? 86 : 76,
        flagged: true,
        reason: 'CONFIRM_PAYEE',
        note:
          named.length === 1
            ? `Amount, date and payee fit ${i.reference}, but other invoices have the same amount.`
            : `Amount and date fit ${i.reference}, but the payment doesn't name ${i.vendorName}. Check the payee.`,
      } satisfies Proposal;
    }
    if (byAmount.length > 1) {
      const closest = [...byAmount].sort(
        (a, b) =>
          Math.abs(t.paidAt.getTime() - a.dueDate.getTime()) -
          Math.abs(t.paidAt.getTime() - b.dueDate.getTime()),
      )[0];
      return {
        ...base,
        invoiceId: closest.id,
        status: 'UNMATCHED',
        matchedBy: 'AMOUNT_DATE',
        confidence: 60,
        flagged: true,
        reason: 'MULTIPLE_INVOICES',
        note: `${byAmount.length} open invoices have this amount. ${closest.reference} is due closest to the payment date.`,
      } satisfies Proposal;
    }

    // 3. Nothing fits.
    return {
      ...base,
      invoiceId: null,
      status: 'UNMATCHED',
      matchedBy: null,
      confidence: null,
      flagged: true,
      reason: 'NO_INVOICE',
      note: 'No open invoice is close to this amount or payee. Choose an invoice, or mark the payment as not invoice-related.',
    } satisfies Proposal;
  });
}

/** Invoice status from how much confirmed matches have paid. */
export const invoiceStatus = (amount: number, paid: number) =>
  paid + CENT >= amount ? 'MATCHED' : paid > CENT ? 'PARTIAL' : 'PENDING';

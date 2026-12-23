export const PAYMENTS = ['CC', 'GPay', 'Cash'] as const;
export type Payment = (typeof PAYMENTS)[number];

export const PAYMENT_NAMES: Record<Payment, string> = {
  CC: 'Credit Card',
  GPay: 'Google Pay',
  Cash: 'Cash',
};

export const CATEGORIES = [
  'Food', 'Groceries', 'Travel', 'Bills', 'Shopping', 'Health', 'Entertainment', 'Lend', 'Other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export type Kind = 'expense' | 'refund';

export interface EntryFields {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  description: string;
  category: Category;
  payment: Payment;
  /** A refund is stored as a positive amount and subtracted from totals. */
  kind: Kind;
  /** Whole paise, so sums are exact. */
  amount: number;
}

export interface Entry extends EntryFields {
  id: string;
  /** The number shown by "list". It never changes and is never reused within a month. */
  number: number;
}

/** A deleted entry. It no longer counts, and is kept so it can be looked up or put back. */
export interface DeletedEntry extends Entry {
  /** When it was deleted, in milliseconds. */
  deletedAt: number;
}

/** One run of the tracker, from "new month" to the next "new month". */
export interface Period {
  id: string;
  startsOn: string;
  closedOn: string | null;
  /** The list this one replaced, if any. */
  previousId: string | null;
}

export const MAX_AMOUNT = 1_000_000_000_00; // ₹100 crore, in paise
export const MAX_DESCRIPTION = 120;

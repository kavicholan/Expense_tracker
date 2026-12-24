import { addDays } from './dates';
import { CATEGORIES, PAYMENTS, type Category, type Entry, type EntryFields, type Kind, type Payment } from './types';

/** Refunds count against spending. */
export const signed = (e: Pick<EntryFields, 'kind' | 'amount'>) => (e.kind === 'refund' ? -e.amount : e.amount);

export const sum = (entries: Entry[]) => entries.reduce((total, e) => total + signed(e), 0);

/** Money lent, or paid back. It's expected back, so it is never part of what was spent. */
export const isLoan = (e: Pick<EntryFields, 'category'>) => e.category === 'Lend';
const spending = (entries: Entry[]) => entries.filter((e) => !isLoan(e));

export interface Totals {
  byPayment: Record<Payment, number>;
  total: number;
  /** CC + GPay + Cash equals the total, which is summed separately. */
  balanced: boolean;
}

/** What was spent. Always computed from the full list. Nothing keeps a running figure. */
export function totalsOf(entries: Entry[]): Totals {
  const spent = spending(entries);
  const byPayment = Object.fromEntries(
    PAYMENTS.map((p) => [p, sum(spent.filter((e) => e.payment === p))]),
  ) as Record<Payment, number>;
  const total = sum(spent);
  return { byPayment, total, balanced: byPayment.CC + byPayment.GPay + byPayment.Cash === total };
}

export const totalOn = (entries: Entry[], date: string) => sum(spending(entries).filter((e) => e.date === date));

/** What was lent, and what came back, both as positive amounts. */
function loanTotals(entries: Entry[]) {
  const amount = (kind: Kind) => entries.reduce((all, e) => (isLoan(e) && e.kind === kind ? all + e.amount : all), 0);
  return { lent: amount('expense'), paidBack: amount('refund') };
}

/** "₹2,530" or "₹2,530 · ₹427 lent · ₹100 paid back". Loans are always named, never added in. */
export function describeTotal(entries: Entry[]): string {
  const { lent, paidBack } = loanTotals(entries);
  const spent = spending(entries).length > 0 || entries.length === 0;
  return [
    spent && rupees(totalsOf(entries).total), lent > 0 && `${rupees(lent)} lent`, paidBack > 0 && `${rupees(paidBack)} paid back`,
  ].filter(Boolean).join(' · ');
}

/** Entries dated from `from` to `to`, both included. An empty date leaves that end open. */
export const entriesBetween = (entries: Entry[], from: string, to: string) =>
  entries.filter((e) => (!from || e.date >= from) && (!to || e.date <= to));

export interface ReportDay extends Totals {
  date: string;
  running: number;
}

export interface Report {
  days: ReportDay[];
  totals: Totals;
  categories: { category: Category; total: number }[];
  highestDay: ReportDay | null;
  biggest: Entry[];
  /** Shown beside the totals, and not part of them. */
  lent: number;
  paidBack: number;
}

export function buildReport(all: Entry[]): Report {
  const entries = spending(all);
  const dates = [...new Set(entries.map((e) => e.date))].sort();
  let running = 0;
  const days = dates.map((date) => {
    const totals = totalsOf(entries.filter((e) => e.date === date));
    running += totals.total;
    return { date, ...totals, running };
  });

  const categories = CATEGORIES
    .map((category) => ({ category, entries: entries.filter((e) => e.category === category) }))
    .filter((c) => c.entries.length > 0)
    .map((c) => ({ category: c.category, total: sum(c.entries) }))
    .sort((a, b) => b.total - a.total);

  const highestDay = days.reduce<ReportDay | null>(
    (best, day) => (day.total > (best?.total ?? 0) ? day : best), null);

  const biggest = entries
    .filter((e) => e.kind === 'expense')
    .sort((a, b) => b.amount - a.amount || a.number - b.number)
    .slice(0, 3);

  return { days, totals: totalsOf(entries), categories, highestDay, biggest, ...loanTotals(all) };
}

const FILLER = /\b(?:the|a|an|for|at|in|on|to|from|of|my|and|with)\b/g;
const wordsIn = (description: string) =>
  description.toLowerCase().replace(FILLER, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Same day, amount and payment type, and one description contains the other's words
 * ("tea" and "evening tea").
 */
export function findDuplicate<T extends EntryFields>(entry: EntryFields, existing: T[]): T | null {
  const a = wordsIn(entry.description);
  return existing.find((other) => {
    if (other.date !== entry.date || other.amount !== entry.amount
      || other.payment !== entry.payment || other.kind !== entry.kind) return false;
    const b = wordsIn(other.description);
    return a.every((w) => b.includes(w)) || b.every((w) => a.includes(w));
  }) ?? null;
}

const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const withPaise = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function rupees(paise: number): string {
  const size = Math.abs(paise);
  const text = (size % 100 === 0 ? whole : withPaise).format(size / 100);
  return `${paise < 0 ? '−' : ''}₹${text}`;
}

/** Short form for chart axes: ₹900, ₹2.5K, ₹1.2L. */
export function compactRupees(paise: number): string {
  const size = Math.abs(paise) / 100;
  const [divisor, suffix] = size >= 1e7 ? [1e7, 'Cr'] : size >= 1e5 ? [1e5, 'L'] : size >= 1e3 ? [1e3, 'K'] : [1, ''];
  return `${paise < 0 ? '−' : ''}₹${Math.round((size / divisor) * 10) / 10}${suffix}`;
}

/**
 * The report's days with the days in between filled in at zero, so a chart keeps
 * time to scale. A list that spans more than two months keeps only its own days.
 */
export function chartDays(days: ReportDay[]): ReportDay[] {
  if (days.length < 2) return days;
  const known = new Map(days.map((d) => [d.date, d]));
  const last = days[days.length - 1].date;
  const filled: ReportDay[] = [];
  let running = 0;
  for (let date = days[0].date; date <= last; date = addDays(date, 1)) {
    const day = known.get(date) ?? { date, byPayment: { CC: 0, GPay: 0, Cash: 0 }, total: 0, balanced: true, running };
    running = day.running;
    filled.push(day);
    if (filled.length > 62) return days;
  }
  return filled;
}

/** Evenly spaced round values covering the data and zero, for an axis. */
export function axisTicks(values: number[]): number[] {
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  if (high === low) return [0];
  const rough = (high - low) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const ticks: number[] = [];
  for (let i = Math.floor(low / step); i <= Math.ceil(high / step); i += 1) ticks.push(i * step);
  return ticks;
}

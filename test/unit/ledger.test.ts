import { expect, test } from 'vitest';
import { axisTicks, buildReport, chartDays, compactRupees, entriesBetween, rupees, totalOn, totalsOf } from '../../lib/ledger';
import type { Category, Entry, Kind, Payment } from '../../lib/types';

let number = 0;
const entry = (date: string, payment: Payment, rs: number, category: Category = 'Food', kind: Kind = 'expense'): Entry => {
  number += 1;
  return { id: String(number), number, date, payment, amount: Math.round(rs * 100), category, kind, description: 'x' };
};

const entries = [
  entry('2026-12-02', 'CC', 450, 'Groceries'),
  entry('2026-12-01', 'Cash', 60),
  entry('2026-12-02', 'GPay', 120, 'Travel'),
  entry('2026-12-03', 'CC', 200, 'Groceries', 'refund'),
  entry('2026-12-03', 'Cash', 0.1),
  entry('2026-12-03', 'Cash', 0.2),
];

test('totals subtract refunds and balance', () => {
  expect(totalsOf(entries)).toEqual({
    byPayment: { CC: 25000, GPay: 12000, Cash: 6030 }, total: 43030, balanced: true,
  });
  expect(totalOn(entries, '2026-12-03')).toBe(-19970);
  expect(totalsOf([]).total).toBe(0);
});

test('an entry outside the three payment types is caught', () => {
  const bad = { ...entries[0], payment: 'UPI' as Payment };
  expect(totalsOf([bad]).balanced).toBe(false);
});

test('report has ordered days with a running total', () => {
  const report = buildReport(entries);
  expect(report.days.map((d) => [d.date, d.total, d.running])).toEqual([
    ['2026-12-01', 6000, 6000], ['2026-12-02', 57000, 63000], ['2026-12-03', -19970, 43030],
  ]);
  expect(report.days.at(-1)!.running).toBe(report.totals.total);
  expect(report.categories).toEqual([
    { category: 'Groceries', total: 25000 },
    { category: 'Travel', total: 12000 },
    { category: 'Food', total: 6030 },
  ]);
  expect(report.highestDay?.date).toBe('2026-12-02');
  expect(report.biggest.map((e) => e.amount)).toEqual([45000, 12000, 6000]);
});

test('an empty report has no highest day', () => {
  expect(buildReport([])).toMatchObject({ days: [], highestDay: null, biggest: [] });
});

test('rupees uses Indian grouping and shows paise only when there are some', () => {
  expect(rupees(12345600)).toBe('₹1,23,456');
  expect(rupees(4950)).toBe('₹49.50');
  expect(rupees(-20000)).toBe('−₹200');
  expect(rupees(0)).toBe('₹0');
});

test('chart days fill the gaps at zero and carry the running total', () => {
  const { days } = buildReport([entry('2026-11-29', 'CC', 100), entry('2026-12-02', 'Cash', 50)]);
  expect(chartDays(days).map((d) => [d.date, d.total, d.running])).toEqual([
    ['2026-11-29', 10000, 10000], ['2026-11-30', 0, 10000], ['2026-12-01', 0, 10000], ['2026-12-02', 5000, 15000],
  ]);
  const sparse = buildReport([entry('2026-01-01', 'CC', 100), entry('2026-12-02', 'Cash', 50)]).days;
  expect(chartDays(sparse)).toEqual(sparse);
});

test('axis ticks are round, evenly spaced and cover the data', () => {
  expect(axisTicks([242900, 63000])).toEqual([0, 100000, 200000, 300000]);
  expect(axisTicks([30000, -20000])).toEqual([-20000, 0, 20000, 40000]);
  expect(axisTicks([0, 0])).toEqual([0]);
});

test('compact rupees', () => {
  expect([90000, 250000, 12000000, -150000, 0].map(compactRupees)).toEqual(['₹900', '₹2.5K', '₹1.2L', '−₹1.5K', '₹0']);
});

test('date ranges include both ends, and an empty end is open', () => {
  const dates = (from: string, to: string) => entriesBetween(entries, from, to).map((e) => e.date.slice(8));
  expect(dates('2026-12-01', '2026-12-02')).toEqual(['02', '01', '02']);
  expect(dates('2026-12-02', '2026-12-02')).toEqual(['02', '02']);
  expect(dates('2026-12-03', '')).toEqual(['03', '03', '03']);
  expect(dates('', '2026-12-01')).toEqual(['01']);
  expect(dates('2026-12-04', '')).toEqual([]);
});

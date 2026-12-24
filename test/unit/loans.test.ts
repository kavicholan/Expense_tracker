import { expect, test } from 'vitest';
import { buildReport, describeTotal, totalOn, totalsOf } from '../../lib/ledger';
import { loansIn, personOf } from '../../lib/loans';
import type { Category, Entry, Kind } from '../../lib/types';

let number = 0;
const entry = (date: string, description: string, rs: number, kind: Kind = 'expense', category: Category = 'Lend'): Entry => {
  number += 1;
  return { id: String(number), number, date, payment: 'GPay', amount: rs * 100, category, kind, description };
};
const balances = (...entries: Entry[]) => loansIn(entries).people.map((p) => [p.person, p.owed / 100, p.since]);

test.each([
  ['Ravi', 'Ravi'], ['Lent to Ravi', 'Ravi'], ['Lent Priya for lunch', 'Priya'], ['ravi kumar', 'Ravi kumar'],
  ['Ravi lent', 'Ravi'], ['Lend money to Anbu', 'Anbu'], ['Ravi - rent', 'Ravi'], ['Ravi (rent)', 'Ravi'],
  ['Loan to my brother', 'My brother'], ['Money back from Ravi', 'Ravi'], ['Jean-Paul', 'Jean-Paul'], ['ரவி', 'ரவி'],
  ['Balendran', 'Balendran'], ['Tony', 'Tony'], ['Lend', ''], ['Lent', ''], ['Lent money', ''], ['Lent for lunch', ''],
])('%s is with "%s"', (description, person) => {
  expect(personOf(description)).toBe(person);
});

test('each person has one balance, whatever the wording, largest first', () => {
  expect(balances(
    entry('2026-12-01', 'Karrup', 100),
    entry('2026-12-02', 'Lokes', 327),
    entry('2026-12-03', 'Lent to karrup', 50),
    entry('2026-12-04', 'Karrup', 30, 'refund'),
    entry('2026-12-04', 'Tea', 20, 'expense', 'Food'),
  )).toEqual([['Lokes', 327, '2026-12-02'], ['Karrup', 120, '2026-12-01']]);
});

test('someone who paid everything back is left out, and a later loan starts a new date', () => {
  const settled = [entry('2026-11-02', 'Ravi', 500), entry('2026-12-01', 'Ravi', 500, 'refund')];
  expect(balances(...settled)).toEqual([]);
  expect(balances(...settled, entry('2026-12-20', 'Ravi', 80))).toEqual([['Ravi', 80, '2026-12-20']]);
  // Entered in either order on one day.
  expect(balances(entry('2026-12-01', 'Ravi', 40, 'refund'), entry('2026-12-01', 'Ravi', 100)))
    .toEqual([['Ravi', 60, '2026-12-01']]);
});

test('paying extra does not lower what others owe', () => {
  const loans = loansIn([entry('2026-12-01', 'Ravi', 100), entry('2026-12-02', 'Ravi', 150, 'refund'), entry('2026-12-02', 'Lokes', 327)]);
  expect(loans.people.map((p) => [p.person, p.owed])).toEqual([['Lokes', 32700], ['Ravi', -5000]]);
  expect(loans.total).toBe(32700);
});

test('a repayment that names nobody still lowers the total and is pointed out', () => {
  const back = entry('2026-12-03', 'Lend', 100, 'refund');
  const loans = loansIn([entry('2026-12-01', 'Karrup', 100), entry('2026-12-02', 'Lokes', 327), back]);
  expect(loans.total).toBe(32700);
  expect(loans.unnamed).toEqual({ entries: [back], owed: -10000 });
  expect(loansIn([back]).total).toBe(0);
  expect(loansIn([entry('2026-12-01', 'Lend', 100), back]).unnamed).toBeNull();
});

test('lent money is never part of what was spent', () => {
  const day = '2026-12-23';
  const list = [
    entry(day, 'Petrol', 310, 'expense', 'Travel'), entry(day, 'Karrup', 100), entry(day, 'Lokes', 327),
    entry('2026-12-24', 'Karrup', 40, 'refund'),
  ];
  expect(totalsOf(list)).toEqual({ byPayment: { CC: 0, GPay: 31000, Cash: 0 }, total: 31000, balanced: true });
  expect(totalOn(list, day)).toBe(31000);
  const report = buildReport(list);
  expect(report).toMatchObject({ lent: 42700, paidBack: 4000, totals: { total: 31000 } });
  expect(report.categories).toEqual([{ category: 'Travel', total: 31000 }]);
  expect(report.days.map((d) => d.date)).toEqual([day]);
  expect(report.biggest.map((e) => e.description)).toEqual(['Petrol']);
  expect(buildReport([list[0]])).toMatchObject({ lent: 0, paidBack: 0 });
});

test('a list total names lent money separately', () => {
  const petrol = entry('2026-12-23', 'Petrol', 310, 'expense', 'Travel');
  const lent = entry('2026-12-23', 'Karrup', 100);
  const back = entry('2026-12-24', 'Karrup', 40, 'refund');
  expect(describeTotal([petrol])).toBe('₹310');
  expect(describeTotal([petrol, lent])).toBe('₹310 · ₹100 lent');
  expect(describeTotal([petrol, lent, back])).toBe('₹310 · ₹100 lent · ₹40 paid back');
  expect(describeTotal([lent, back])).toBe('₹100 lent · ₹40 paid back');
  expect(describeTotal([back])).toBe('₹40 paid back');
  expect(describeTotal([])).toBe('₹0');
});

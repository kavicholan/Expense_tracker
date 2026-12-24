// Runs against the Firebase emulator: npm run test:rules
import { readFileSync } from 'node:fs';
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { totalsOf } from '../../lib/ledger';
import { loansIn } from '../../lib/loans';
import { createStore, type Snapshot } from '../../lib/store';
import { CATEGORIES, type EntryFields } from '../../lib/types';

const TODAY = '2026-12-23';
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-expense-tracker-tests',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
beforeEach(() => env.clearFirestore());
afterAll(() => env.cleanup());

const dbFor = (uid: string | null) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore() as unknown as Firestore;

const tea: EntryFields = {
  date: TODAY, description: 'Tea', category: 'Food', payment: 'Cash', kind: 'expense', amount: 6000,
};
const auto: EntryFields = { ...tea, description: 'Auto', category: 'Travel', payment: 'GPay', amount: 12000 };

async function setUp(uid = 'asha') {
  const db = dbFor(uid);
  const store = createStore(db, uid);
  await store.open(TODAY);
  const active = async () => (await getDoc(doc(db, 'users', uid))).data()!.activePeriodId as string;
  return { db, store, active, periodId: await active() };
}

describe('store', () => {
  test('opening twice keeps the same list', async () => {
    const { store, active, periodId } = await setUp();
    await store.open(TODAY);
    expect(await active()).toBe(periodId);
  });

  test('numbers are not reused after a delete, and undo restores the old number', async () => {
    const { store, periodId } = await setUp();
    const [first, second] = await store.add(periodId, [tea, auto]);
    expect([first.number, second.number]).toEqual([1, 2]);
    const removed = await store.remove(periodId, second.id);
    const [third] = await store.add(periodId, [tea]);
    expect(third.number).toBe(3);
    await store.restore(periodId, removed.id);
    expect((await store.readEntries(periodId)).map((e) => [e.number, e.description]))
      .toEqual([[1, 'Tea'], [2, 'Auto'], [3, 'Tea']]);
  });

  test('deleted entries are kept, newest first, until they are restored', async () => {
    const { store, active, periodId } = await setUp();
    const [first, second] = await store.add(periodId, [tea, auto]);
    const before = Date.now();
    await store.remove(periodId, first.id);
    await store.edit(periodId, second.id, { amount: 15000 });
    await store.remove(periodId, second.id);
    expect(await store.readEntries(periodId)).toEqual([]);

    const deleted = await store.readDeleted(periodId);
    expect(deleted).toMatchObject([{ ...second, amount: 15000 }, first]);
    expect(Math.abs(deleted[0].deletedAt - before)).toBeLessThan(60_000);
    await expect(store.remove(periodId, first.id)).rejects.toThrow('already deleted');

    await store.restore(periodId, first.id);
    expect(await store.readEntries(periodId)).toEqual([first]);
    expect((await store.readDeleted(periodId)).map((e) => e.id)).toEqual([second.id]);
    await expect(store.restore(periodId, first.id)).rejects.toThrow('already restored');

    // It stays with its month, and a closed month can't be changed.
    await store.startNew(periodId, TODAY);
    expect(await store.readDeleted(await active())).toEqual([]);
    expect((await store.readDeleted(periodId)).map((e) => e.id)).toEqual([second.id]);
    await expect(store.restore(periodId, second.id)).rejects.toThrow('closed on another device');
  });

  test('simultaneous adds get different numbers', async () => {
    const { store, periodId } = await setUp();
    await Promise.all([store.add(periodId, [tea]), store.add(periodId, [auto]), store.add(periodId, [tea])]);
    expect((await store.readEntries(periodId)).map((e) => e.number)).toEqual([1, 2, 3]);
  });

  test('editing changes the totals', async () => {
    const { store, periodId } = await setUp();
    const [entry] = await store.add(periodId, [tea, auto]);
    const { before, after } = await store.edit(periodId, entry.id, { payment: 'CC', amount: 50000 });
    expect(before.amount).toBe(6000);
    expect(after).toMatchObject({ number: 1, payment: 'CC', amount: 50000, description: 'Tea' });
    expect(totalsOf(await store.readEntries(periodId))).toEqual({
      byPayment: { CC: 50000, GPay: 12000, Cash: 0 }, total: 62000, balanced: true,
    });
  });

  test('a new month starts at zero, keeps the old list, and can be undone while empty', async () => {
    const { store, active, periodId } = await setUp();
    await store.add(periodId, [tea]);
    await store.startNew(periodId, TODAY);
    const next = await active();
    expect(next).not.toBe(periodId);
    expect(await store.readEntries(next)).toEqual([]);
    expect(await store.readEntries(periodId)).toHaveLength(1);
    expect((await store.closedPeriods()).map((p) => p.id)).toEqual([periodId]);
    await expect(store.add(periodId, [tea])).rejects.toThrow('closed on another device');

    await store.reopen(periodId);
    expect(await active()).toBe(periodId);
    expect(await store.closedPeriods()).toEqual([]);

    await store.startNew(periodId, TODAY);
    await store.add(await active(), [auto]);
    await expect(store.reopen(periodId)).rejects.toThrow('already has entries');
  });

  test('loans from closed months are still found, and nothing else is', async () => {
    const { store, active, periodId } = await setUp();
    const loan: EntryFields = { ...tea, description: 'Ravi', category: 'Lend', payment: 'GPay', amount: 50000 };
    expect(await store.closedLoans()).toEqual([]);
    const [, first] = await store.add(periodId, [tea, loan]);
    expect(await store.closedLoans()).toEqual([]); // The current month is watched instead.
    await store.startNew(periodId, TODAY);
    const second = await active();
    const [repaid] = await store.add(second, [{ ...loan, kind: 'refund', amount: 20000 }, auto]);
    await store.startNew(second, TODAY);

    const found = await store.closedLoans();
    expect(found.sort((a, b) => b.amount - a.amount)).toEqual([first, repaid]);
    expect(loansIn(found)).toMatchObject({ total: 30000, people: [{ person: 'Ravi', owed: 30000 }] });
  });

  test('watch follows changes and a new month', async () => {
    const { store, periodId } = await setUp();
    const seen: Snapshot[] = [];
    const stop = store.watch((s) => seen.push(s), (e) => { throw e; });
    const latest = (check: (s: Snapshot) => boolean) =>
      expect.poll(() => seen.length > 0 && check(seen[seen.length - 1])).toBe(true);
    const [, second] = await store.add(periodId, [tea, auto]);
    await latest((s) => s.period.id === periodId && s.entries.length === 2);
    await store.remove(periodId, second.id);
    await latest((s) => s.entries.length === 1 && s.deleted.length === 1);
    await store.startNew(periodId, TODAY);
    await latest((s) => s.period.previousId === periodId && s.entries.length === 0 && s.deleted.length === 0);
    stop();
  });
});

describe('security rules', () => {
  test('nobody else can read or write a list', async () => {
    const { store, periodId } = await setUp();
    const [entry, gone] = await store.add(periodId, [tea, auto]);
    await store.remove(periodId, gone.id);
    for (const db of [dbFor('ravi'), dbFor(null)]) {
      const entries = collection(db, 'users', 'asha', 'periods', periodId, 'entries');
      await assertFails(getDoc(doc(db, 'users', 'asha')));
      await assertFails(getDocs(entries));
      await assertFails(deleteDoc(doc(entries, entry.id)));
      await assertFails(setDoc(doc(entries), { ...tea, number: 9 }));
      const deleted = collection(db, 'users', 'asha', 'periods', periodId, 'deleted');
      await assertFails(getDocs(deleted));
      await assertFails(deleteDoc(doc(deleted, gone.id)));
      await assertFails(setDoc(doc(deleted), { ...tea, number: 9, deletedAt: serverTimestamp() }));
    }
    await assertFails(setDoc(doc(dbFor('asha'), 'elsewhere', 'x'), { a: 1 }));
  });

  test('malformed entries are refused even from the owner', async () => {
    const { db, store, periodId } = await setUp();
    const entries = collection(db, 'users', 'asha', 'periods', periodId, 'entries');
    const good = { ...tea, number: 1 };
    await assertSucceeds(setDoc(doc(entries), good));
    for (const bad of [
      { amount: -5 }, { amount: 0 }, { amount: 1.5 }, { amount: '60' }, { payment: 'UPI' }, { category: 'Misc' },
      { kind: 'income' }, { date: '23/12/2026' }, { description: '' }, { description: 'x'.repeat(121) }, { extra: true },
    ]) {
      await assertFails(setDoc(doc(entries), { ...good, ...bad }));
    }
    const [entry] = await store.add(periodId, [tea]);
    await assertFails(updateDoc(doc(entries, entry.id), { number: 50 }));
  });

  test('the rules accept every category the app offers', async () => {
    const { db, periodId } = await setUp();
    const entries = collection(db, 'users', 'asha', 'periods', periodId, 'entries');
    for (const category of CATEGORIES) await assertSucceeds(setDoc(doc(entries), { ...tea, category, number: 1 }));
  });

  test('a delete record needs a whole entry and the real time', async () => {
    const { db, periodId } = await setUp();
    const deleted = collection(db, 'users', 'asha', 'periods', periodId, 'deleted');
    const good = { ...tea, number: 1, deletedAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(deleted), good));
    for (const bad of [{ deletedAt: new Date(2026, 0, 1) }, { amount: 0 }, { extra: true }]) {
      await assertFails(setDoc(doc(deleted), { ...good, ...bad }));
    }
    await assertFails(setDoc(doc(deleted), { ...tea, number: 1 }));
  });

  test('a list with entries cannot be deleted, and its counter cannot go back', async () => {
    const { db, store, periodId } = await setUp();
    await store.add(periodId, [tea]);
    const period = doc(db, 'users', 'asha', 'periods', periodId);
    await assertFails(deleteDoc(period));
    await assertFails(updateDoc(period, { nextNumber: 1 }));
  });
});

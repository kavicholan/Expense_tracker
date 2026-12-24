import {
  collection, doc, getDocs, getDocsFromServer, onSnapshot, orderBy, query, runTransaction, serverTimestamp, where,
  type DocumentSnapshot, type Firestore, type Transaction,
} from 'firebase/firestore';
import type { DeletedEntry, Entry, EntryFields, Period } from './types';

/*
 * users/{uid}                            { activePeriodId }
 * users/{uid}/periods/{id}               one list, from "new month" to "new month"
 * users/{uid}/periods/{id}/entries/{id}  one expense or refund
 * users/{uid}/periods/{id}/deleted/{id}  a deleted entry under its old id, with deletedAt
 *
 * Every write is a transaction. Transactions need a connection, so a save either
 * finishes or fails visibly instead of waiting unseen on the device.
 */

export interface Snapshot {
  period: Period;
  entries: Entry[];
  /** Newest deletion first. */
  deleted: DeletedEntry[];
}

export class ListChangedError extends Error {
  constructor(message = 'This month was closed on another device. Check the totals, then send that again.') {
    super(message);
  }
}

const toPeriod = (snapshot: DocumentSnapshot): Period => {
  const { startsOn, closedOn, previousId } = snapshot.data()!;
  return { id: snapshot.id, startsOn, closedOn, previousId };
};

const toEntry = (snapshot: DocumentSnapshot) => ({ id: snapshot.id, ...snapshot.data() }) as Entry;

const toDeleted = (snapshot: DocumentSnapshot): DeletedEntry =>
  ({ ...toEntry(snapshot), deletedAt: snapshot.data()!.deletedAt.toMillis() });

const toFields = ({ date, description, category, payment, kind, amount }: EntryFields): EntryFields =>
  ({ date, description, category, payment, kind, amount });

export function createStore(db: Firestore, uid: string) {
  const user = doc(db, 'users', uid);
  const periods = collection(user, 'periods');
  const periodDoc = (id: string) => doc(periods, id);
  const entriesOf = (periodId: string) => collection(periodDoc(periodId), 'entries');
  const byNumber = (periodId: string) => query(entriesOf(periodId), orderBy('number'));
  const deletedOf = (periodId: string) => collection(periodDoc(periodId), 'deleted');
  const newestDeleted = (periodId: string) => query(deletedOf(periodId), orderBy('deletedAt', 'desc'));

  async function requireActive(tx: Transaction, periodId: string) {
    const snapshot = await tx.get(user);
    if (snapshot.data()?.activePeriodId !== periodId) throw new ListChangedError();
  }

  async function requireEntry(tx: Transaction, periodId: string, entryId: string) {
    const snapshot = await tx.get(doc(entriesOf(periodId), entryId));
    if (!snapshot.exists()) throw new ListChangedError('That entry was already deleted.');
    return toEntry(snapshot);
  }

  return {
    /** Creates the first list the first time someone signs in. */
    open: (today: string) => runTransaction(db, async (tx) => {
      if ((await tx.get(user)).exists()) return;
      const first = doc(periods);
      tx.set(first, { startsOn: today, closedOn: null, previousId: null, nextNumber: 1 });
      tx.set(user, { activePeriodId: first.id });
    }),

    /** Follows the active list, including when another device starts a new month. */
    watch(onChange: (snapshot: Snapshot) => void, onError: (error: Error) => void): () => void {
      let stopPeriod = () => {};
      let activeId: string | null = null;
      const stopUser = onSnapshot(user, (snapshot) => {
        const id: string | undefined = snapshot.data()?.activePeriodId;
        if (!id || id === activeId) return;
        activeId = id;
        stopPeriod();
        let period: Period | null = null;
        let entries: Entry[] | null = null;
        let deleted: DeletedEntry[] = [];
        const emit = () => {
          if (period && entries) onChange({ period, entries, deleted });
        };
        const stops = [
          onSnapshot(periodDoc(id), (s) => {
            if (!s.exists()) return;
            period = toPeriod(s);
            emit();
          }, onError),
          onSnapshot(byNumber(id), (s) => {
            entries = s.docs.map(toEntry);
            emit();
          }, onError),
          onSnapshot(newestDeleted(id), (s) => {
            deleted = s.docs.map(toDeleted);
            emit();
          }, onError),
        ];
        stopPeriod = () => stops.forEach((stop) => stop());
      }, onError);
      return () => {
        stopUser();
        stopPeriod();
      };
    },

    /** The full list as stored, for recalculating totals after a change. */
    readEntries: async (periodId: string): Promise<Entry[]> =>
      (await getDocsFromServer(byNumber(periodId))).docs.map(toEntry),

    readDeleted: async (periodId: string): Promise<DeletedEntry[]> =>
      (await getDocsFromServer(newestDeleted(periodId))).docs.map(toDeleted),

    add: (periodId: string, items: EntryFields[]) => runTransaction(db, async (tx) => {
      await requireActive(tx, periodId);
      const period = await tx.get(periodDoc(periodId));
      const first: number = period.data()!.nextNumber;
      const added = items.map((item, i): Entry => {
        const target = doc(entriesOf(periodId));
        const data = { ...toFields(item), number: first + i };
        tx.set(target, data);
        return { id: target.id, ...data };
      });
      tx.update(periodDoc(periodId), { nextNumber: first + items.length });
      return added;
    }),

    /** Returns the entry before and after, so the change can be shown and undone. */
    edit: (periodId: string, entryId: string, changes: Partial<EntryFields>) => runTransaction(db, async (tx) => {
      await requireActive(tx, periodId);
      const before = await requireEntry(tx, periodId, entryId);
      const after: Entry = { ...before, ...changes };
      tx.set(doc(entriesOf(periodId), entryId), { ...toFields(after), number: after.number });
      return { before, after };
    }),

    /** Takes the entry off the list and records it as deleted, or does neither. */
    remove: (periodId: string, entryId: string) => runTransaction(db, async (tx) => {
      await requireActive(tx, periodId);
      const entry = await requireEntry(tx, periodId, entryId);
      tx.delete(doc(entriesOf(periodId), entryId));
      tx.set(doc(deletedOf(periodId), entryId), { ...toFields(entry), number: entry.number, deletedAt: serverTimestamp() });
      return entry;
    }),

    /** Puts a deleted entry back under its old number. */
    restore: (periodId: string, entryId: string) => runTransaction(db, async (tx) => {
      await requireActive(tx, periodId);
      const record = await tx.get(doc(deletedOf(periodId), entryId));
      if (!record.exists()) throw new ListChangedError('That entry was already restored.');
      const entry = toEntry(record);
      tx.set(doc(entriesOf(periodId), entryId), { ...toFields(entry), number: entry.number });
      tx.delete(record.ref);
    }),

    /** Closes the list and starts an empty one. The closed list is kept. */
    startNew: (periodId: string, today: string) => runTransaction(db, async (tx) => {
      await requireActive(tx, periodId);
      const next = doc(periods);
      tx.set(next, { startsOn: today, closedOn: null, previousId: periodId, nextNumber: 1 });
      tx.update(periodDoc(periodId), { closedOn: today });
      tx.set(user, { activePeriodId: next.id });
    }),

    /** Undoes startNew, as long as nothing has been added to the new list. */
    reopen: (periodId: string) => runTransaction(db, async (tx) => {
      const activeId: string | undefined = (await tx.get(user)).data()?.activePeriodId;
      if (!activeId) throw new ListChangedError();
      const active = await tx.get(periodDoc(activeId));
      if (active.data()?.previousId !== periodId || active.data()?.nextNumber !== 1) {
        throw new ListChangedError('The new list already has entries, so the old one stays closed.');
      }
      tx.update(periodDoc(periodId), { closedOn: null });
      tx.set(user, { activePeriodId: periodId });
      tx.delete(periodDoc(activeId));
    }),

    /** Loans and repayments from every closed list. Read from the server, so one that can't be read fails visibly. */
    closedLoans: async (): Promise<Entry[]> => {
      const closed = await getDocsFromServer(query(periods, where('closedOn', '!=', null)));
      const lists = await Promise.all(closed.docs.map((p) =>
        getDocsFromServer(query(entriesOf(p.id), where('category', '==', 'Lend')))));
      return lists.flatMap((list) => list.docs.map(toEntry));
    },

    closedPeriods: async (): Promise<Period[]> =>
      (await getDocs(query(periods, where('closedOn', '!=', null), orderBy('closedOn', 'desc')))).docs.map(toPeriod),
  };
}

export type Store = ReturnType<typeof createStore>;

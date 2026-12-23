'use client';

import { ArrowLeft, History, Search } from 'lucide-react';
import { useState } from 'react';
import { shortDate } from '../lib/dates';
import { rupees, signed } from '../lib/ledger';
import { PAYMENT_NAMES, PAYMENTS, type DeletedEntry, type Entry, type Payment } from '../lib/types';
import { DeletedList } from './DeletedList';
import { EntryList, PaymentName } from './EntryList';

const total = (entries: Entry[]) => entries.reduce((sum, e) => sum + signed(e), 0);

export function EntriesTab({ entries, deleted, today, busy, onEdit, onDelete, onRestore }: {
  entries: Entry[];
  deleted: DeletedEntry[];
  today: string;
  busy: boolean;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
  onRestore: (entry: DeletedEntry) => void;
}) {
  const [query, setQuery] = useState('');
  const [payment, setPayment] = useState<Payment | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);

  if (showDeleted) {
    return (
      <div className="stack">
        <button className="link back" onClick={() => setShowDeleted(false)}><ArrowLeft size={17} aria-hidden="true" />All entries</button>
        {deleted.length > 0
          ? <DeletedList entries={deleted} today={today} disabled={busy} onRestore={onRestore} />
          : (
            <section className="card empty">
              <h2>Nothing deleted</h2>
              <p className="quiet">When you delete an entry, it&apos;s kept here with the date and time, so you can restore it.</p>
            </section>
          )}
      </div>
    );
  }

  const deletedButton = (
    <button className="link" onClick={() => setShowDeleted(true)}>
      <History size={17} aria-hidden="true" />Deleted{deleted.length > 0 && ` (${deleted.length})`}
    </button>
  );

  if (entries.length === 0) {
    return (
      <section className="card empty">
        <h2>No entries yet</h2>
        <p className="quiet">Add what you spent on the Home tab and it will be listed here.</p>
        <a className="button primary" href="#home">Add an expense</a>
        {deleted.length > 0 && deletedButton}
      </section>
    );
  }

  const q = query.trim().toLowerCase().replace(/^#/, '');
  const shown = entries.filter((e) => (!payment || e.payment === payment)
    && (!q || e.description.toLowerCase().includes(q) || e.category.toLowerCase().includes(q) || String(e.number) === q));
  const dates = [...new Set(shown.map((e) => e.date))].sort().reverse();

  return (
    <div className="stack">
      <div className="toolbar">
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search entries</span>
          <input type="search" value={query} placeholder="Search tea, travel or #5" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="segments" role="group" aria-label="Payment type">
          <button aria-pressed={payment === null} onClick={() => setPayment(null)}>All</button>
          {PAYMENTS.map((p) => (
            <button key={p} aria-pressed={payment === p} onClick={() => setPayment(p)} aria-label={PAYMENT_NAMES[p]}>
              <PaymentName payment={p} />
            </button>
          ))}
        </div>
      </div>
      <div className="list-summary">
        <p className="quiet" role="status">
          {shown.length === 1 ? '1 entry' : `${shown.length} entries`}, {rupees(total(shown))}
        </p>
        {deletedButton}
      </div>
      {shown.length === 0 && <section className="card empty"><h2>No matches</h2><p className="quiet">Try another word or payment type.</p></section>}
      {dates.map((date) => {
        const day = shown.filter((e) => e.date === date).sort((a, b) => b.number - a.number);
        return (
          <section key={date} className="card">
            <header><h2>{date === today ? 'Today' : shortDate(date, today)}</h2><span className="amount">{rupees(total(day))}</span></header>
            <EntryList entries={day} today={today} showDate={false} disabled={busy} onEdit={onEdit} onDelete={onDelete} />
          </section>
        );
      })}
    </div>
  );
}

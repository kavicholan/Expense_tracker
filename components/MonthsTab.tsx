'use client';

import { ArrowLeft, CalendarCheck, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { shortDate } from '../lib/dates';
import { describeError } from '../lib/errors';
import { entriesBetween } from '../lib/ledger';
import type { Store } from '../lib/store';
import type { DeletedEntry, Entry, Period } from '../lib/types';
import { DeletedList } from './DeletedList';
import { EntryList } from './EntryList';
import { ReportView } from './ReportView';

function rangeTitle(from: string, to: string, today: string): string {
  if (!to) return `From ${shortDate(from, today)}`;
  if (!from) return `Up to ${shortDate(to, today)}`;
  return from === to ? shortDate(from, today) : `${shortDate(from, today)} to ${shortDate(to, today)}`;
}

/** Closed months with their final reports, and a report for any dates across all months. */
export function MonthsTab({ store, entries, today, selected, onSelect }: {
  store: Store;
  /** The current month, which counts towards chosen dates too. */
  entries: Entry[];
  today: string;
  selected: string | null;
  onSelect: (periodId: string | null) => void;
}) {
  const [periods, setPeriods] = useState<Period[] | null>(null);
  const [report, setReport] = useState<{ id: string; entries: Entry[]; deleted: DeletedEntry[] } | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [closedEntries, setClosedEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState('');
  const filtering = from !== '' || to !== '';

  useEffect(() => {
    let current = true;
    store.closedPeriods()
      .then((all) => { if (current) { setPeriods(all); setError(''); } })
      .catch((e) => { if (current) setError(describeError(e)); });
    return () => { current = false; };
  }, [store]);

  // Closed months don't change, so they are read once and then filtered here.
  useEffect(() => {
    if (!filtering || !periods || closedEntries) return undefined;
    let current = true;
    Promise.all(periods.map((p) => store.readEntries(p.id)))
      .then((lists) => { if (current) setClosedEntries(lists.flat()); })
      .catch((e) => { if (current) setError(describeError(e)); });
    return () => { current = false; };
  }, [store, periods, filtering, closedEntries]);

  useEffect(() => {
    if (!selected) return undefined;
    let current = true;
    Promise.all([store.readEntries(selected), store.readDeleted(selected)])
      .then(([entries, deleted]) => { if (current) { setReport({ id: selected, entries, deleted }); setError(''); } })
      .catch((e) => { if (current) setError(describeError(e)); });
    return () => { current = false; };
  }, [store, selected]);

  if (error) return <p className="problem" role="alert">{error}</p>;

  if (selected) {
    return (
      <div className="stack">
        <button className="link back" onClick={() => onSelect(null)}><ArrowLeft size={17} aria-hidden="true" />All months</button>
        {report?.id !== selected ? <p className="quiet">Loading the report…</p> : (
          <>
            <ReportView entries={report.entries} today={today} />
            {report.deleted.length > 0 && <DeletedList entries={report.deleted} today={today} />}
          </>
        )}
      </div>
    );
  }

  const filter = (
    <section className="card">
      <header>
        <h2>Filter by date</h2>
        <button className="link" disabled={!filtering} onClick={() => { setFrom(''); setTo(''); }}>Clear</button>
      </header>
      <div className="field-pair">
        <label className="field">From
          <input type="date" max={to || today} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">To
          <input type="date" min={from} max={today} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {from && to && from > to
        ? <p className="problem" role="alert">The From date is after the To date.</p>
        : <p className="quiet">Covers this month and all past months.</p>}
    </section>
  );

  const results = () => {
    if (from && to && from > to) return null;
    if (!closedEntries) return <p className="quiet">Loading entries…</p>;
    const found = entriesBetween([...closedEntries, ...entries], from, to)
      .sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number);
    const title = rangeTitle(from, to, today);
    if (found.length === 0) {
      return (
        <section className="card empty">
          <h2>No entries for these dates</h2>
          <p className="quiet">{title}: nothing was recorded. Try a wider range.</p>
        </section>
      );
    }
    return (
      <>
        <ReportView
          entries={found} today={today} title={title}
          action={<span className="quiet">{found.length === 1 ? '1 entry' : `${found.length} entries`}</span>}
        />
        <section className="card">
          <h3>Entries</h3>
          <EntryList entries={found} today={today} showNumber={false} />
        </section>
      </>
    );
  };

  const months = () => {
    if (!periods) return <p className="quiet">Loading past months…</p>;
    if (periods.length === 0) {
      return (
        <section className="card empty">
          <h2>No past months yet</h2>
          <p className="quiet">When you start a new month, the finished one is kept here with its final report.</p>
        </section>
      );
    }
    return (
      <ul className="months">
        {periods.map((p) => (
          <li key={p.id}>
            <button className="card" onClick={() => onSelect(p.id)}>
              <span className="category-icon food" aria-hidden="true"><CalendarCheck size={20} /></span>
              <span className="entry-text">
                <span className="entry-name">
                  {p.startsOn === p.closedOn ? shortDate(p.closedOn, today) : `${shortDate(p.startsOn, today)} to ${shortDate(p.closedOn!, today)}`}
                </span>
                <span className="quiet">View final report</span>
              </span>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    );
  };

  return <div className="stack">{filter}{filtering ? results() : months()}</div>;
}

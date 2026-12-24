'use client';

import { shortDate } from '../lib/dates';
import { rupees } from '../lib/ledger';
import type { Loans } from '../lib/loans';
import type { Entry } from '../lib/types';
import { CategoryIcon } from './EntryList';

/** Each person's balance across all months. Nothing is shown when everything is settled. */
export function WhoOwes({ loans, entries, today, busy, problem, onPaidBack, onEdit }: {
  loans: Loans;
  /** The current month, whose entries can still be changed. */
  entries: Entry[];
  today: string;
  busy: boolean;
  /** Set when past months couldn't be read. */
  problem: string;
  onPaidBack: (person: string) => void;
  onEdit: (entry: Entry) => void;
}) {
  const { people, unnamed, total } = loans;
  if (people.length === 0 && !unnamed && !problem) return null;
  const canName = unnamed?.entries.find((e) => entries.some((other) => other.id === e.id));

  return (
    <section className="card">
      <header><h2>Who owes me</h2><span className="amount">{rupees(total)}</span></header>
      {problem && <p className="problem" role="alert">Loans from past months are missing here. {problem}</p>}
      <ul className="entries">
        {people.map((p) => (
          <li key={p.person}>
            <CategoryIcon category="Lend" />
            <div className="entry-text">
              <span className="entry-name">{p.person}</span>
              <span className="quiet">{p.owed > 0 ? `Since ${shortDate(p.since, today)}` : 'Paid more than you lent'}</span>
            </div>
            <div className="entry-money">
              <span className="amount">{p.owed > 0 ? rupees(p.owed) : `${rupees(-p.owed)} extra`}</span>
              {p.owed > 0 && (
                <button className="link" disabled={busy} onClick={() => onPaidBack(p.person)} aria-label={`${p.person} paid back`}>Paid back</button>
              )}
            </div>
          </li>
        ))}
        {unnamed && (
          <li>
            <CategoryIcon category="Lend" />
            <div className="entry-text">
              <span className="entry-name">No name</span>
              <span className="quiet">{unnamed.owed > 0 ? 'Lent' : 'Paid back'}, but the entry doesn&rsquo;t say who</span>
            </div>
            <div className="entry-money">
              <span className="amount">{rupees(unnamed.owed)}</span>
              {canName && <button className="link" disabled={busy} onClick={() => onEdit(canName)}>Add name</button>}
            </div>
          </li>
        )}
      </ul>
    </section>
  );
}

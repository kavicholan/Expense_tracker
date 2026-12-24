'use client';

import { dateAndTime, shortDate } from '../lib/dates';
import { isLoan, rupees, signed } from '../lib/ledger';
import type { DeletedEntry } from '../lib/types';
import { CategoryIcon, PaymentName } from './EntryList';

/** A month's deleted entries, and when each one was deleted. */
export function DeletedList({ entries, today, disabled, onRestore }: {
  entries: DeletedEntry[];
  today: string;
  disabled?: boolean;
  /** Left out for a closed month, which can't be changed. */
  onRestore?: (entry: DeletedEntry) => void;
}) {
  return (
    <section className="card">
      <header>
        <h2>Deleted</h2>
        <span className="quiet">{entries.length === 1 ? '1 entry' : `${entries.length} entries`}</span>
      </header>
      <p className="quiet">These don&apos;t count in any totals.</p>
      <ul className="entries">
        {entries.map((e) => (
          <li key={e.id}>
            <CategoryIcon category={e.category} />
            <div className="entry-text">
              <span className="entry-name">{e.description}{e.kind === 'refund' && <em className="tag">{isLoan(e) ? 'Paid back' : 'Refund'}</em>}</span>
              <span className="quiet">#{e.number} · {shortDate(e.date, today)} · {e.category}</span>
              <span className="quiet">Deleted {dateAndTime(e.deletedAt, today)}</span>
            </div>
            <div className="entry-money">
              <s className="amount">{rupees(signed(e))}</s>
              <PaymentName payment={e.payment} />
              {onRestore && (
                <button className="link" disabled={disabled} onClick={() => onRestore(e)} aria-label={`Restore entry ${e.number}, ${e.description}`}>Restore</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

'use client';

import type { ReactNode } from 'react';
import { monthName, shortDate } from '../lib/dates';
import { buildReport, rupees } from '../lib/ledger';
import { PAYMENT_NAMES, PAYMENTS, type Entry } from '../lib/types';
import { DayChart } from './DayChart';
import { CategoryIcon, PaymentName } from './EntryList';

/** "December 2026" when every entry falls in one month, otherwise the dates it spans. */
export function listTitle(entries: Entry[], today: string): string {
  const dates = entries.map((e) => e.date).sort();
  if (dates.length === 0) return monthName(today);
  const [first, last] = [dates[0], dates[dates.length - 1]];
  return first.slice(0, 7) === last.slice(0, 7)
    ? monthName(first)
    : `${shortDate(first, today)} to ${shortDate(last, today)}`;
}

export function ReportView({ entries, today, title, action }: {
  entries: Entry[];
  today: string;
  /** For chosen dates. Without it, the entries are one month's list. */
  title?: string;
  action?: ReactNode;
}) {
  const { days, totals, categories, highestDay, biggest, lent, paidBack } = buildReport(entries);
  const largestCategory = Math.max(1, ...categories.map((c) => c.total));
  // Shares of a whole only make sense when nothing is below zero.
  const hasShares = totals.total > 0 && PAYMENTS.every((p) => totals.byPayment[p] >= 0);
  const share = (amount: number) => Math.round((amount / totals.total) * 100);

  return (
    <div className="stack">
      <div className="page-title"><h2>{title ?? listTitle(entries, today)}</h2>{action}</div>

      <div className="report-top">
        <section className="card">
          <h3>Total spent</h3>
          <p className="big">{rupees(totals.total)}</p>
          {hasShares && (
            <div className="split" aria-hidden="true">
              {PAYMENTS.filter((p) => totals.byPayment[p] > 0).map((p) => (
                <i key={p} className={p.toLowerCase()} style={{ flexGrow: totals.byPayment[p] }} />
              ))}
            </div>
          )}
          <dl className="split-legend">
            {PAYMENTS.map((p) => (
              <div key={p}>
                <dt><PaymentName payment={p}>{PAYMENT_NAMES[p]}</PaymentName></dt>
                <dd>{rupees(totals.byPayment[p])}{hasShares && <span className="quiet"> {share(totals.byPayment[p])}%</span>}</dd>
              </div>
            ))}
          </dl>
          <p className={totals.balanced ? 'quiet' : 'problem'}>
            {totals.balanced
              ? `Checked: CC + GPay + Cash = ${rupees(totals.total)}`
              : 'CC + GPay + Cash doesn\'t equal the total. An entry has an unknown payment type.'}
          </p>
          {(lent > 0 || paidBack > 0) && (
            <>
              <dl className="split-legend apart">
                <div><dt>Lent</dt><dd>{rupees(lent)}</dd></div>
                <div><dt>Paid back to you</dt><dd>{rupees(paidBack)}</dd></div>
              </dl>
              <p className="quiet">Loans aren&rsquo;t part of the total.</p>
            </>
          )}
        </section>

        <section className="card">
          <h3>Highest spending day</h3>
          {highestDay
            ? <><p className="big">{rupees(highestDay.total)}</p><p className="quiet">{shortDate(highestDay.date, today)}</p></>
            : <p className="quiet">None yet</p>}
          <h3>Biggest expenses</h3>
          <ol className="biggest">
            {biggest.map((e) => (
              <li key={e.id}>
                <CategoryIcon category={e.category} />
                <div className="entry-text"><span className="entry-name">{e.description}</span><span className="quiet">{e.payment} · {shortDate(e.date, today)}</span></div>
                <span className="amount">{rupees(e.amount)}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {days.length > 1 && (
        <section className="card">
          <h3>Spending per day</h3>
          <DayChart days={days} highest={highestDay} today={today} />
        </section>
      )}

      <section className="card">
        <h3>By category</h3>
        <ul className="categories">
          {categories.map((c) => (
            <li key={c.category}>
              <CategoryIcon category={c.category} />
              <span>{c.category}</span>
              <span className="track" aria-hidden="true"><i style={{ width: `${Math.max(0, (c.total / largestCategory) * 100)}%` }} /></span>
              <span className="amount">{rupees(c.total)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h3>Day by day</h3>
        <div className="scroll" tabIndex={0} role="group" aria-label="Day by day table">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                {PAYMENTS.map((p) => <th key={p} className="num">{PAYMENT_NAMES[p]}</th>)}
                <th className="num">Day total</th><th className="num">{title ? 'Running total' : 'Month running total'}</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date}>
                  <td className="nowrap">{shortDate(d.date, today)}</td>
                  {PAYMENTS.map((p) => <td key={p} className={d.byPayment[p] === 0 ? 'num quiet' : 'num'}>{rupees(d.byPayment[p])}</td>)}
                  <td className="num strong">{rupees(d.total)}</td><td className="num">{rupees(d.running)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{title ? 'Total' : 'Month'}</th>
                {PAYMENTS.map((p) => <td key={p} className="num">{rupees(totals.byPayment[p])}</td>)}
                <td className="num">{rupees(totals.total)}</td><td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}

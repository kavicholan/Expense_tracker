'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { shortDate } from '../lib/dates';
import { axisTicks, chartDays, compactRupees, rupees, type ReportDay } from '../lib/ledger';
import { PAYMENTS } from '../lib/types';
import { PaymentName } from './EntryList';

/** Spending per day. The day-by-day table on the same page has every value. */
export function DayChart({ days: reportDays, highest, today }: {
  days: ReportDay[];
  highest: ReportDay | null;
  today: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const days = chartDays(reportDays);
  const ticks = axisTicks(days.map((d) => d.total));
  const low = ticks[0];
  const range = ticks[ticks.length - 1] - low || 1;
  const percent = (value: number) => ((value - low) / range) * 100;
  const labelEvery = Math.ceil(days.length / 6);
  const day = active === null ? null : days[active];

  const onPointerMove = (event: PointerEvent) => {
    const box = plot.current!.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * days.length);
    setActive(Math.min(days.length - 1, Math.max(0, index)));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((i) => Math.min(days.length - 1, Math.max(0, (i ?? days.length - 1) + step)));
  };

  return (
    <div className="day-chart">
      <div className="axis" aria-hidden="true">
        {ticks.map((t) => <span key={t} style={{ bottom: `${percent(t)}%` }}>{compactRupees(t)}</span>)}
      </div>
      <div
        ref={plot} className="plot" tabIndex={0} role="group"
        aria-label={`Spending per day, ${days.length} days. Use the left and right arrow keys to read each day.`}
        onPointerMove={onPointerMove} onPointerDown={onPointerMove} onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((i) => i ?? days.length - 1)} onBlur={() => setActive(null)} onKeyDown={onKeyDown}
      >
        {ticks.map((t) => <i key={t} className={t === 0 ? 'grid zero' : 'grid'} style={{ bottom: `${percent(t)}%` }} />)}
        {days.map((d, i) => (
          <div key={d.date} className={`slot${active === i ? ' active' : ''}`}>
            <i
              className={d.total < 0 ? 'bar below' : 'bar'}
              style={{ bottom: `${percent(Math.min(0, d.total))}%`, height: `${(Math.abs(d.total) / range) * 100}%` }}
            />
            {highest?.date === d.date && active === null && (
              <span className="bar-label" style={{ bottom: `calc(${percent(d.total)}% + 4px)` }}>{rupees(d.total)}</span>
            )}
            {i % labelEvery === 0 && <span className="day-label" aria-hidden="true">{shortDate(d.date, d.date)}</span>}
          </div>
        ))}
        {day && active !== null && (
          <div className="tooltip" role="status" style={{ left: `clamp(80px, ${((active + 0.5) / days.length) * 100}%, calc(100% - 80px))` }}>
            <strong>{rupees(day.total)}</strong> <span className="quiet">{shortDate(day.date, today)}</span>
            {PAYMENTS.filter((p) => day.byPayment[p] !== 0).map((p) => (
              <div key={p}><PaymentName payment={p} /><span>{rupees(day.byPayment[p])}</span></div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

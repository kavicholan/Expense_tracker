'use client';

import { ArrowRight, ArrowUp, Banknote, CircleHelp, CreditCard, Smartphone, X } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { monthName } from '../lib/dates';
import { rupees, totalOn, totalsOf } from '../lib/ledger';
import type { Question } from '../lib/parse';
import { PAYMENT_NAMES, PAYMENTS, type Entry, type EntryFields } from '../lib/types';
import { AddForm, type Picked } from './AddForm';
import { EntryList } from './EntryList';
import { Logo } from './Logo';

export interface Result {
  added: Entry[];
  /** Left out on purpose, such as a card bill payment. */
  notCounted: string[];
  /** Couldn't be read. */
  notRecorded: string[];
}

const PAYMENT_ICONS = { CC: CreditCard, GPay: Smartphone, Cash: Banknote };
const EXAMPLES = ['CC 450 groceries, GPay 120 auto', 'yesterday Cash 60 tea', 'refund 500 shoes CC'];

export function HomeTab(props: {
  entries: Entry[];
  /** Still to come back from everyone, in paise. */
  owedToMe: number;
  whoOwes: ReactNode;
  today: string;
  busy: boolean;
  picked: Picked;
  /** Shows the text box instead of the dropdowns. */
  typing: boolean;
  text: string;
  result: Result | null;
  question: Question | null;
  waiting: number;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onPick: (picked: Picked) => void;
  onAdd: (fields: EntryFields) => void;
  onTyping: (typing: boolean) => void;
  onText: (text: string) => void;
  onSend: (text: string) => void;
  onDismiss: () => void;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
}) {
  const { entries, today, busy, text, result, question, waiting, inputRef, onText, onSend, onEdit, onDelete } = props;
  // Some questions can only be answered in words.
  const mustType = question !== null && question.options.length === 0;
  const typing = props.typing || mustType;
  const totals = totalsOf(entries);
  // What was just added is already on screen in its own card.
  const justAdded = new Set(result?.added.map((e) => e.id));
  const recent = entries.filter((e) => !justAdded.has(e.id)).sort((a, b) => b.number - a.number).slice(0, 5);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onSend(text);
  };

  // A new question can land below the screen. One that was already open when the tab opened stays put.
  const questionCard = useRef<HTMLElement>(null);
  const seen = useRef(question);
  useEffect(() => {
    if (question && question !== seen.current) questionCard.current?.scrollIntoView({ block: 'nearest' });
    seen.current = question;
  }, [question]);

  const switchInput = () => {
    flushSync(() => props.onTyping(!typing));
    inputRef.current?.focus();
  };

  return (
    <div className="home">
      <section className="hero" aria-label="Totals">
        <Logo />
        <div className="hero-main">
          <p>Spent in {monthName(today)}</p>
          <p className="hero-total" style={{ '--length': rupees(totals.total).length } as CSSProperties}>{rupees(totals.total)}</p>
          <div className="hero-chips">
            <p>Today <strong>{rupees(totalOn(entries, today))}</strong></p>
            {props.owedToMe > 0 && <p>Owed to me <strong>{rupees(props.owedToMe)}</strong></p>}
          </div>
        </div>
        <dl>
          {PAYMENTS.map((p) => {
            const Icon = PAYMENT_ICONS[p];
            return (
              <div key={p}>
                <dt><Icon size={18} aria-hidden="true" />{PAYMENT_NAMES[p]}</dt>
                <dd>{rupees(totals.byPayment[p])}</dd>
              </div>
            );
          })}
        </dl>
        {!totals.balanced && (
          <p role="alert">CC + GPay + Cash doesn&rsquo;t equal the total. An entry has an unknown payment type.</p>
        )}
      </section>

      <div className="home-main">
        <section className="card composer">
          <header>
            <h2 id="spend">What did you spend?</h2>
            {!mustType && <button className="link" onClick={switchInput}>{typing ? 'Use dropdowns' : 'Type it instead'}</button>}
          </header>
          {typing ? (
            <form className="composer-box" onSubmit={(e) => { e.preventDefault(); onSend(text); }}>
              <textarea
                aria-labelledby="spend" ref={inputRef} rows={1} value={text} placeholder="Cash 60 tea"
                onChange={(e) => onText(e.target.value)} onKeyDown={onKeyDown}
              />
              <button className="primary round" disabled={busy || !text.trim()} aria-label={busy ? 'Saving' : 'Add'}>
                {busy ? <span className="spinner" /> : <ArrowUp size={22} />}
              </button>
            </form>
          ) : <AddForm picked={props.picked} today={today} busy={busy} onPick={props.onPick} onAdd={props.onAdd} />}
          {typing && entries.length === 0 && (
            <div className="chips" role="group" aria-label="Examples to try">
              {EXAMPLES.map((example) => (
                <button key={example} className="chip" onClick={() => { onText(example); inputRef.current?.focus(); }}>{example}</button>
              ))}
            </div>
          )}
        </section>

        <div aria-live="polite" className="stack">
          {question && (
            <section className="card question" ref={questionCard}>
              <h2><CircleHelp size={22} aria-hidden="true" />{question.text}</h2>
              <div className="actions">
                {question.options.map((option) => (
                  <button key={option} className="answer" disabled={busy} onClick={() => onSend(option)}>{option}</button>
                ))}
                <button className="link" disabled={busy} onClick={() => onSend('skip')}>Skip this entry</button>
              </div>
              {question.options.length === 0 && <p className="quiet">Type the answer in the box above.</p>}
              {waiting > 0 && <p className="quiet">{waiting} more to answer after this.</p>}
            </section>
          )}

          {result && (
            <section className="card appear">
              <header>
                <h2>{result.added.length > 0 ? `Added ${result.added.length === 1 ? '1 entry' : `${result.added.length} entries`}` : 'Nothing added'}</h2>
                <button className="icon-button" onClick={props.onDismiss} aria-label="Dismiss"><X size={18} /></button>
              </header>
              {result.added.length > 0 && <EntryList entries={result.added} today={today} disabled={busy} onEdit={onEdit} onDelete={onDelete} />}
              {result.notCounted.length > 0 && (
                <div className="note"><h3>Not counted</h3><ul>{result.notCounted.map((n, i) => <li key={i}>{n}</li>)}</ul></div>
              )}
              {result.notRecorded.length > 0 && (
                <div className="note problem"><h3>Not recorded</h3><ul>{result.notRecorded.map((n, i) => <li key={i}>{n}</li>)}</ul></div>
              )}
            </section>
          )}
        </div>
      </div>

      <div className="stack">
        {props.whoOwes}
        <section className="card recent">
          <header>
            <h2>Recent</h2>
            {entries.length > 0 && <a href="#entries">See all <ArrowRight size={16} aria-hidden="true" /></a>}
          </header>
          {recent.length > 0
            ? <EntryList entries={recent} today={today} disabled={busy} onEdit={onEdit} />
            : <p className="quiet">{entries.length > 0 ? 'Earlier entries show up here.' : 'Your latest entries show up here.'}</p>}
        </section>
      </div>
    </div>
  );
}

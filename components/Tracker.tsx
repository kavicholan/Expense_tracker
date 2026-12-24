'use client';

import { CalendarDays, ChartColumn, House, List, LogOut, X, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { monthName, toDateString } from '../lib/dates';
import { describeError } from '../lib/errors';
import { firebase, usingEmulators } from '../lib/firebase';
import { isLoan, rupees, signed, totalsOf } from '../lib/ledger';
import { loansIn, personOf, samePerson } from '../lib/loans';
import {
  answerQuestion, findEntry, nextQuestion, parseCommand, parseEdit, parseMessage, toDraft, toFields,
  type Command, type Draft, type Question,
} from '../lib/parse';
import { createStore, type Snapshot } from '../lib/store';
import type { Entry, EntryFields } from '../lib/types';
import { NOTHING_PICKED, type Picked } from './AddForm';
import { EditDialog } from './EditDialog';
import { EntriesTab } from './EntriesTab';
import { FormDialog } from './FormDialog';
import { HomeTab, type Result } from './HomeTab';
import { Logo } from './Logo';
import { MonthsTab } from './MonthsTab';
import { PaidBackDialog } from './PaidBackDialog';
import { ReportView } from './ReportView';
import { ThemePicker } from './ThemePicker';
import { WhoOwes } from './WhoOwes';

const TABS = [
  { id: 'home', name: 'Home', icon: House },
  { id: 'entries', name: 'Entries', icon: List },
  { id: 'report', name: 'Report', icon: ChartColumn },
  { id: 'months', name: 'Months', icon: CalendarDays },
] as const satisfies readonly { id: string; name: string; icon: LucideIcon }[];
type Tab = (typeof TABS)[number]['id'];

interface Notice {
  text: string;
  problem?: boolean;
  /** Adds the month's current total, which is what a change is usually about. */
  showTotal?: boolean;
  /** For a loan, adds what this person owes now instead. */
  person?: string;
  undo?: () => Promise<Notice>;
}

type Pending = { draft: Draft; question: Question };

const today = () => toDateString(new Date());
const summary = (e: Entry) => `#${e.number} ${e.description}, ${e.payment} ${rupees(signed(e))}`;
/** The figure that a change to this entry affects. */
const affected = (e: Entry): Partial<Notice> => (isLoan(e) ? { person: personOf(e.description) } : { showTotal: true });

/** The tab lives in the address, so reload and the back button work. */
function useTab(): [Tab, (tab: Tab) => void] {
  const [tab, setTab] = useState<Tab>('home');
  useEffect(() => {
    const read = () => setTab(TABS.find((t) => `#${t.id}` === window.location.hash)?.id ?? 'home');
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  // After the new tab is laid out, so the browser doesn't hold on to the old position.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [tab]);
  return [tab, (next) => { window.location.hash = next; }];
}

export function Tracker({ uid, email, onSignOut }: { uid: string; email: string | null; onSignOut: () => void }) {
  const store = useMemo(() => createStore(firebase().db, uid), [uid]);
  const [tab, openTab] = useTab();
  const [list, setList] = useState<Snapshot | null>(null);
  const [loadError, setLoadError] = useState('');
  const [picked, setPicked] = useState<Picked>(NOTHING_PICKED);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [editError, setEditError] = useState('');
  const [month, setMonth] = useState<string | null>(null);
  const [payer, setPayer] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [earlier, setEarlier] = useState<{ periodId: string; loans: Entry[]; problem: string } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const pendingKey = `pending-${uid}`;

  useEffect(() => {
    const fail = (e: unknown) => setLoadError(describeError(e));
    store.open(today()).catch(fail);
    return store.watch((snapshot) => {
      setLoadError('');
      setList(snapshot);
    }, fail);
  }, [store]);

  // Loans outlive the month they were made in. Closed months don't change, so they are read once.
  const periodId = list?.period.id;
  useEffect(() => {
    if (!periodId) return undefined;
    let current = true;
    store.closedLoans()
      .then((loans) => { if (current) setEarlier({ periodId, loans, problem: '' }); })
      .catch((e) => { if (current) setEarlier({ periodId, loans: [], problem: describeError(e) }); });
    return () => { current = false; };
  }, [store, periodId]);
  // Nothing is shown until they are read, because a balance without them would be wrong.
  const loans = useMemo(
    () => (list && earlier?.periodId === list.period.id ? loansIn([...earlier.loans, ...list.entries]) : null),
    [list, earlier]);
  const balanceOf = (person: string) => loans?.people.find((p) => samePerson(p.person, person)) ?? null;

  // Unanswered questions survive a reload, so an entry waiting for an answer isn't lost.
  useEffect(() => {
    try {
      setPending(JSON.parse(localStorage.getItem(pendingKey) ?? '[]'));
    } catch {
      localStorage.removeItem(pendingKey);
    }
  }, [pendingKey]);
  const keepPending = useCallback((next: Pending[]) => {
    setPending(next);
    localStorage.setItem(pendingKey, JSON.stringify(next));
  }, [pendingKey]);

  /** Runs one change at a time. Returns whether it worked. */
  const attempt = async (work: () => Promise<Notice | null>, onError?: (message: string) => void) => {
    if (busy) return false;
    setBusy(true);
    setNotice(null);
    try {
      setNotice(await work());
      return true;
    } catch (e) {
      const message = `Not saved. ${describeError(e)}`;
      if (onError) onError(message);
      else setNotice({ text: message, problem: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const restore = async (periodId: string, entry: Entry): Promise<Notice> => {
    await store.restore(periodId, entry.id);
    return { text: `Restored ${summary(entry)}.`, ...affected(entry) };
  };

  const remove = async (periodId: string, entry: Entry): Promise<Notice> => {
    const removed = await store.remove(periodId, entry.id);
    setResult(null);
    return { text: `Deleted ${summary(removed)}.`, ...affected(removed), undo: () => restore(periodId, removed) };
  };

  const edit = async (periodId: string, entryId: string, changes: Partial<EntryFields>): Promise<Notice> => {
    const { after } = await store.edit(periodId, entryId, changes);
    setResult(null);
    return { text: `Saved ${summary(after)}.`, ...affected(after) };
  };

  const startNewMonth = async ({ period }: Snapshot): Promise<Notice> => {
    const closing = await store.readEntries(period.id);
    if (closing.length === 0) return { text: 'This month is already empty, so there is nothing to close.' };
    if (pending.length > 0) {
      openTab('home');
      return { text: 'Answer or skip the open question first, so nothing is left out of the final report.' };
    }
    await store.startNew(period.id, today());
    setResult(null);
    setMonth(period.id);
    openTab('months');
    return {
      text: 'This is the final report. A new month has started from zero.',
      undo: async () => {
        await store.reopen(period.id);
        setMonth(null);
        openTab('report');
        return { text: 'The month is open again.', showTotal: true };
      },
    };
  };

  const run = async (command: Command, current: Snapshot): Promise<Notice | null> => {
    switch (command.type) {
      case 'bad':
        return { text: command.message };
      case 'list':
        openTab('entries');
        return null;
      case 'report':
        openTab('report');
        return null;
      case 'new-month':
        return startNewMonth(current);
      case 'edit':
      case 'delete': {
        const entry = findEntry(current.entries, command.number);
        if (!entry) return { text: `There is no entry ${command.number}. The Entries tab shows the numbers.` };
        if (command.type === 'delete') return remove(current.period.id, entry);
        if (!command.rest) {
          setEditError('');
          setEditing(entry.id);
          return null;
        }
        const parsed = parseEdit(command.rest, today(), entry.category);
        return 'problem' in parsed
          ? { text: `${parsed.problem} Try "edit ${entry.number} cash 80", or "edit ${entry.number}" for a form.` }
          : edit(current.period.id, entry.id, parsed.changes);
      }
    }
  };

  /** Saves the drafts that are complete and keeps the rest as questions. Returns what was saved. */
  const record = async ({ period, entries }: Snapshot, drafts: Draft[], waiting: Pending[]) => {
    const ready: EntryFields[] = [];
    const questions: Pending[] = [];
    for (const typed of drafts) {
      // "refund 500 Ravi" is a repayment when Ravi owes money.
      const repaid = typed.kind === 'refund' && !typed.category && (balanceOf(personOf(typed.description))?.owed ?? 0) > 0;
      const draft: Draft = repaid ? { ...typed, category: 'Lend' } : typed;
      const question = nextQuestion(draft, [...entries, ...ready], period, today());
      if (question) questions.push({ draft, question });
      else ready.push(toFields(draft)!);
    }
    const added = ready.length > 0 ? await store.add(period.id, ready) : [];
    keepPending([...questions, ...waiting]);
    return added;
  };

  const showResult = (next: Result) => setResult(Object.values(next).some((part) => part.length > 0) ? next : null);

  const send = async (raw: string) => {
    const typed = raw.trim();
    if (!typed || !list) return;
    const worked = await attempt(async () => {
      const command = parseCommand(typed);
      if (command) return run(command, list);

      const [first, ...waiting] = pending;
      const answer = first && answerQuestion(first.draft, first.question, typed);
      if (answer && 'dropped' in answer) {
        keepPending(waiting);
        setResult({ added: [], notCounted: [`${first.draft.text}: ${answer.dropped}`], notRecorded: [] });
      } else if (answer) {
        showResult({ added: await record(list, [answer.draft], waiting), notCounted: [], notRecorded: [] });
      } else {
        const items = parseMessage(typed, today());
        showResult({
          added: await record(list, items.flatMap((i) => (i.type === 'draft' ? [i.draft] : [])), pending),
          notCounted: items.flatMap((i) => (i.type === 'skipped' ? [`${i.text}: ${i.reason}`] : [])),
          notRecorded: items.flatMap((i) => (i.type === 'problem' ? [`${i.text}: ${i.message}`] : [])),
        });
      }
      return null;
    });
    // Answering with a button leaves anything half-typed in the box alone.
    if (worked && raw === text) setText('');
    input.current?.focus({ preventScroll: true });
  };

  const addPicked = async (fields: EntryFields) => {
    const worked = list && await attempt(async () => {
      const [added] = await record(list, [toDraft(fields)], pending);
      setResult(null);
      if (!added) return null; // It has a question to answer first.
      return { text: `Added ${summary(added)}.`, ...affected(added), undo: () => remove(list.period.id, added) };
    });
    if (worked) setPicked(NOTHING_PICKED);
  };

  const addPaidBack = async (fields: EntryFields) => {
    const worked = list && await attempt(async () => {
      const [added] = await store.add(list.period.id, [fields]);
      setResult(null);
      return { text: `Added ${summary(added)}.`, ...affected(added), undo: () => remove(list.period.id, added) };
    }, setEditError);
    if (worked) setPayer(null);
  };

  /** "Ravi owes ₹200." */
  const standing = (person: string) => {
    if (!loans || !person) return '';
    const owed = balanceOf(person)?.owed ?? 0;
    if (owed === 0) return `${person} owes nothing now.`;
    return owed > 0 ? `${person} owes ${rupees(owed)}.` : `${person} has paid ${rupees(-owed)} more than you lent.`;
  };

  if (!list) {
    return (
      <main className="splash" aria-busy={!loadError}>
        <Logo />
        {loadError ? <p role="alert">{loadError}</p> : <p>Loading your entries…</p>}
        {loadError && <button onClick={onSignOut}>Sign out</button>}
      </main>
    );
  }

  const { period, entries, deleted } = list;
  const now = today();
  const latest = entries.reduce((max, e) => (e.date > max ? e.date : max), '');
  const monthIsOver = latest !== '' && latest.slice(0, 7) < now.slice(0, 7);
  const edited = entries.find((e) => e.id === editing) ?? null;
  const paying = payer === null ? null : balanceOf(payer);
  const openEditor = (entry: Entry) => {
    setEditError('');
    setEditing(entry.id);
  };
  const deleteEntry = (entry: Entry) => { void attempt(() => remove(period.id, entry)); };
  const newMonthButton = (
    <button className="outline" disabled={busy} onClick={() => attempt(() => startNewMonth(list))}>Start new month</button>
  );

  return (
    <div className="app">
      <header className="top">
        <div className="brand"><span className="logo-tile"><Logo /></span><h1>Expense Tracker</h1></div>
        <nav className="tabs" aria-label="Sections">
          {TABS.map(({ id, name, icon: Icon }) => (
            <a key={id} href={`#${id}`} aria-current={tab === id ? 'page' : undefined}>
              <span className="tab-icon"><Icon size={20} aria-hidden="true" />{id === 'home' && pending.length > 0 && <b className="badge">{pending.length}<span className="sr-only"> to answer</span></b>}</span>
              {name}
            </a>
          ))}
        </nav>
        <div className="top-actions">
          <ThemePicker />
          <button className="icon-button" onClick={() => setSigningOut(true)} title={email ? `Sign out ${email}` : 'Sign out'} aria-label="Sign out"><LogOut size={19} /></button>
        </div>
      </header>

      <main>
        {loadError && <p className="banner problem" role="alert">{loadError}</p>}
        {monthIsOver && <div className="banner"><p>Your entries are from {monthName(latest)}. Ready to close it?</p>{newMonthButton}</div>}

        {tab === 'home' && (
          <HomeTab
            entries={entries} today={now} busy={busy} picked={picked} typing={typing} text={text} result={result} inputRef={input}
            question={pending[0]?.question ?? null} waiting={Math.max(0, pending.length - 1)}
            onPick={setPicked} onAdd={(fields) => { void addPicked(fields); }} onTyping={setTyping}
            onText={setText} onSend={(value) => { void send(value); }} onDismiss={() => setResult(null)}
            onEdit={openEditor} onDelete={deleteEntry}
            owedToMe={loans?.total ?? 0}
            whoOwes={loans && (
              <WhoOwes
                loans={loans} entries={entries} today={now} busy={busy} problem={earlier?.problem ?? ''} onEdit={openEditor}
                onPaidBack={(person) => { setEditError(''); setPayer(person); }}
              />
            )}
          />
        )}
        {tab === 'entries' && (
          <EntriesTab
            entries={entries} deleted={deleted} today={now} busy={busy} onEdit={openEditor} onDelete={deleteEntry}
            onRestore={(entry) => { void attempt(() => restore(period.id, entry)); }}
          />
        )}
        {tab === 'report' && (entries.length > 0
          ? <ReportView entries={entries} today={now} action={newMonthButton} />
          : (
            <section className="card empty">
              <h2>Nothing to report yet</h2>
              <p className="quiet">Your totals, charts and day-by-day table appear here once you add an expense.</p>
              <a className="button primary" href="#home">Add an expense</a>
            </section>
          ))}
        {tab === 'months' && (
          // Keyed so that closing or reopening a month reads everything again.
          <MonthsTab key={period.id} store={store} entries={entries} today={now} selected={month} onSelect={setMonth} />
        )}

        {usingEmulators && <p className="quiet test-mode">Local test mode: entries are lost when the test Firebase stops.</p>}
      </main>

      <div className="notice-area" role="status">
        {notice && (
          <div className={notice.problem ? 'notice bad' : 'notice'}>
            <p>{notice.text}{notice.showTotal && <> This month: <strong>{rupees(totalsOf(entries).total)}</strong></>}{notice.person !== undefined && <> <strong>{standing(notice.person)}</strong></>}</p>
            {notice.undo && <button disabled={busy} onClick={() => attempt(notice.undo!)}>Undo</button>}
            <button className="icon-button" onClick={() => setNotice(null)} aria-label="Dismiss"><X size={18} /></button>
          </div>
        )}
      </div>

      {edited && (
        <EditDialog
          key={edited.id} entry={edited} today={now} disabled={busy} error={editError} onClose={() => setEditing(null)}
          onSave={async (changes) => {
            if (await attempt(() => edit(period.id, edited.id, changes), setEditError)) setEditing(null);
          }}
          onDelete={async () => {
            if (await attempt(() => remove(period.id, edited), setEditError)) setEditing(null);
          }}
        />
      )}
      {signingOut && (
        <FormDialog title="Sign out?" onSubmit={onSignOut} onClose={() => setSigningOut(false)}>
          <p>{email ? <>You&rsquo;re signed in as <strong>{email}</strong>. </> : null}Your entries stay saved, and you can sign in again at any time.</p>
          <footer>
            <button className="primary">Sign out</button>
            <button type="button" className="link" onClick={() => setSigningOut(false)}>Cancel</button>
          </footer>
        </FormDialog>
      )}
      {paying && (
        <PaidBackDialog
          key={paying.person} balance={paying} today={now} disabled={busy} error={editError}
          onSave={(fields) => { void addPaidBack(fields); }} onClose={() => setPayer(null)}
        />
      )}
    </div>
  );
}

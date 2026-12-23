'use client';

import { Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AMOUNT_HELP, parseAmount } from '../lib/parse';
import {
  CATEGORIES, MAX_DESCRIPTION, PAYMENTS, type Category, type Entry, type EntryFields, type Payment,
} from '../lib/types';
import { PaymentName } from './EntryList';

export function EditDialog({ entry, today, disabled, error, onSave, onDelete, onClose }: {
  entry: Entry;
  today: string;
  disabled: boolean;
  /** Why the last save failed, shown here because the dialog covers the page. */
  error: string;
  onSave: (changes: EntryFields) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    // Opening a dialog focuses its first button, which here would be Close.
    dialog.current.querySelector('input')?.focus();
  }, []);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const amount = parseAmount(text('amount'));
    if (amount === null) {
      setProblem(AMOUNT_HELP);
      return;
    }
    if (!text('description')) {
      setProblem('Enter a description.');
      return;
    }
    setProblem('');
    onSave({
      date: text('date'),
      description: text('description'),
      category: text('category') as Category,
      payment: text('payment') as Payment,
      amount,
      kind: data.get('refund') ? 'refund' : 'expense',
    });
  };

  return (
    <dialog
      ref={dialog} aria-labelledby="edit-title" onClose={onClose}
      onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}
    >
      <form onSubmit={submit}>
        <header>
          <h2 id="edit-title">Edit entry {entry.number}</h2>
          <button type="button" className="icon-button" onClick={() => dialog.current?.close()} aria-label="Close"><X size={20} /></button>
        </header>
        <label className="field">Description
          <input name="description" defaultValue={entry.description} maxLength={MAX_DESCRIPTION} />
        </label>
        <div className="field-pair">
          <label className="field">Amount (₹)<input name="amount" inputMode="decimal" defaultValue={entry.amount / 100} /></label>
          <label className="field">Date<input name="date" type="date" required max={today} defaultValue={entry.date} /></label>
        </div>
        <fieldset className="field">
          <legend>Paid by</legend>
          <div className="segments">
            {PAYMENTS.map((p) => (
              <label key={p}>
                <input className="sr-only" type="radio" name="payment" value={p} defaultChecked={entry.payment === p} />
                <PaymentName payment={p} />
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field">Category
          <select name="category" defaultValue={entry.category}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        </label>
        <label className="check"><input name="refund" type="checkbox" defaultChecked={entry.kind === 'refund'} /> This is a refund</label>
        {(problem || error) && <p className="problem" role="alert">{problem || error}</p>}
        <footer>
          <button className="primary" disabled={disabled}>{disabled ? 'Saving…' : 'Save changes'}</button>
          <button type="button" className="link" disabled={disabled} onClick={onDelete}><Trash2 size={17} aria-hidden="true" />Delete</button>
        </footer>
      </form>
    </dialog>
  );
}

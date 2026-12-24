'use client';

import { useState, type FormEvent } from 'react';
import { AMOUNT_HELP, parseAmount } from '../lib/parse';
import {
  CATEGORIES, MAX_DESCRIPTION, PAYMENT_NAMES, PAYMENTS, type Category, type EntryFields, type Payment,
} from '../lib/types';

export interface Picked {
  category: Category | '';
  amount: string;
  payment: Payment | '';
  /** Empty means today, so a page left open overnight doesn't keep yesterday's date. */
  date: string;
  note: string;
  refund: boolean;
}

export const NOTHING_PICKED: Picked = { category: '', amount: '', payment: '', date: '', note: '', refund: false };

export function AddForm({ picked, today, busy, onPick, onAdd }: {
  picked: Picked;
  today: string;
  busy: boolean;
  onPick: (picked: Picked) => void;
  onAdd: (fields: EntryFields) => void;
}) {
  const [problem, setProblem] = useState('');
  const lending = picked.category === 'Lend';
  const pick = (change: Partial<Picked>) => onPick({ ...picked, ...change });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const { category, payment } = picked;
    if (busy || !category || !payment) return; // The browser asks for these before submitting.
    const amount = parseAmount(picked.amount);
    setProblem(amount === null ? AMOUNT_HELP : '');
    if (amount === null) return;
    onAdd({
      date: picked.date || today, description: picked.note, category, payment, amount,
      kind: picked.refund ? 'refund' : 'expense',
    });
  };

  return (
    <form className="add-form" onSubmit={submit}>
      <div className="field-pair">
        <label className="field">Spent on
          <select required value={picked.category} onChange={(e) => pick({ category: e.target.value as Category })}>
            <option value="" disabled hidden>Choose</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="field">Amount (₹)
          <input required inputMode="decimal" autoComplete="off" placeholder="0" value={picked.amount} onChange={(e) => pick({ amount: e.target.value })} />
        </label>
        <label className="field">Paid by
          <select required value={picked.payment} onChange={(e) => pick({ payment: e.target.value as Payment })}>
            <option value="" disabled hidden>Choose</option>
            {PAYMENTS.map((p) => <option key={p} value={p}>{PAYMENT_NAMES[p]}</option>)}
          </select>
        </label>
        <label className="field">Date
          <input type="date" required max={today} value={picked.date || today} onChange={(e) => pick({ date: e.target.value })} />
        </label>
      </div>
      <label className="field">{!lending ? 'Note (optional)' : picked.refund ? 'Who paid you back?' : 'Who did you lend it to?'}
        <input required={lending} autoComplete="off" placeholder={lending ? 'Name' : 'Tea, petrol, phone bill'} maxLength={MAX_DESCRIPTION} value={picked.note} onChange={(e) => pick({ note: e.target.value })} />
      </label>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="add-row">
        <label className="check"><input type="checkbox" checked={picked.refund} onChange={(e) => pick({ refund: e.target.checked })} /> {lending ? 'Money paid back' : 'This is a refund'}</label>
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Add'}</button>
      </div>
    </form>
  );
}

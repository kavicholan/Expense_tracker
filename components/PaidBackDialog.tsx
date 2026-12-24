'use client';

import { useState } from 'react';
import { rupees } from '../lib/ledger';
import type { Balance } from '../lib/loans';
import { AMOUNT_HELP, parseAmount } from '../lib/parse';
import { PAYMENTS, type EntryFields, type Payment } from '../lib/types';
import { PaymentName } from './EntryList';
import { FormDialog } from './FormDialog';

/** Records money coming back from one person. The full balance is filled in, and can be lowered. */
export function PaidBackDialog({ balance, today, disabled, error, onSave, onClose }: {
  balance: Balance;
  today: string;
  disabled: boolean;
  /** Why the last save failed, shown here because the dialog covers the page. */
  error: string;
  onSave: (fields: EntryFields) => void;
  onClose: () => void;
}) {
  const { person, owed, since } = balance;
  const [problem, setProblem] = useState('');

  const submit = (data: FormData) => {
    const amount = parseAmount(String(data.get('amount')));
    if (amount === null || amount > owed) {
      setProblem(amount === null ? AMOUNT_HELP : `${person} owes ${rupees(owed)}. Enter that or less.`);
      return;
    }
    setProblem('');
    onSave({
      date: String(data.get('date')), description: person, category: 'Lend',
      payment: data.get('payment') as Payment, kind: 'refund', amount,
    });
  };

  return (
    <FormDialog title={`${person} paid you back`} onSubmit={submit} onClose={onClose}>
      <div className="field-pair">
        <label className="field">Amount (₹)<input name="amount" required inputMode="decimal" autoComplete="off" defaultValue={owed / 100} /></label>
        <label className="field">Date<input name="date" type="date" required min={since} max={today} defaultValue={today} /></label>
      </div>
      <fieldset className="field">
        <legend>How did it come back?</legend>
        <div className="segments">
          {PAYMENTS.map((p) => (
            <label key={p}>
              <input className="sr-only" type="radio" name="payment" value={p} required />
              <PaymentName payment={p} />
            </label>
          ))}
        </div>
      </fieldset>
      {(problem || error) && <p className="problem" role="alert">{problem || error}</p>}
      <footer><button className="primary" disabled={disabled}>{disabled ? 'Saving…' : 'Save'}</button></footer>
    </FormDialog>
  );
}

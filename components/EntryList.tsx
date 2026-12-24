'use client';

import {
  Car, Clapperboard, HandCoins, HeartPulse, Pencil, ReceiptText, Shapes, ShoppingBag, ShoppingBasket, Trash2, Utensils,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { shortDate } from '../lib/dates';
import { isLoan, rupees, signed } from '../lib/ledger';
import type { Category, Entry, Payment } from '../lib/types';

const ICONS: Record<Category, LucideIcon> = {
  Food: Utensils,
  Groceries: ShoppingBasket,
  Travel: Car,
  Bills: ReceiptText,
  Shopping: ShoppingBag,
  Health: HeartPulse,
  Entertainment: Clapperboard,
  Lend: HandCoins,
  Other: Shapes,
};

export function CategoryIcon({ category }: { category: Category }) {
  const Icon = ICONS[category];
  return <span className={`category-icon ${category.toLowerCase()}`} aria-hidden="true"><Icon size={20} /></span>;
}

export function PaymentName({ payment, children }: { payment: Payment; children?: ReactNode }) {
  return <span className="payment"><i className={`dot ${payment.toLowerCase()}`} />{children ?? payment}</span>;
}

export function EntryList({ entries, today, showDate = true, showNumber = true, disabled, onEdit, onDelete }: {
  entries: Entry[];
  today: string;
  showDate?: boolean;
  /** Numbers start again each month, so a list across months leaves them out. */
  showNumber?: boolean;
  disabled?: boolean;
  onEdit?: (entry: Entry) => void;
  onDelete?: (entry: Entry) => void;
}) {
  return (
    <ul className="entries">
      {entries.map((e) => (
        <li key={e.id}>
          <CategoryIcon category={e.category} />
          <div className="entry-text">
            <span className="entry-name">{e.description}{e.kind === 'refund' && <em className="tag">{isLoan(e) ? 'Paid back' : 'Refund'}</em>}</span>
            <span className="quiet">{showNumber && `#${e.number} · `}{showDate && `${shortDate(e.date, today)} · `}{e.category}</span>
          </div>
          <div className="entry-money">
            <span className="amount">{rupees(signed(e))}</span>
            <PaymentName payment={e.payment} />
          </div>
          {onEdit && (
            <div className="entry-actions">
              <button className="icon-button" disabled={disabled} onClick={() => onEdit(e)} aria-label={`Edit entry ${e.number}, ${e.description}`}>
                <Pencil size={17} />
              </button>
              {onDelete && (
                <button className="icon-button wide-only" disabled={disabled} onClick={() => onDelete(e)} aria-label={`Delete entry ${e.number}, ${e.description}`}>
                  <Trash2 size={17} />
                </button>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

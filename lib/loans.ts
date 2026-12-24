import { isLoan, sum } from './ledger';
import type { Entry } from './types';

/*
 * Nothing extra is stored for loans. A Lend entry is money lent, a Lend refund is money
 * paid back, and the person is read from the description.
 */

const LEND_WORDS = /\b(?:lend(?:s|ed|ing)?|lent|loan(?:s|ed)?|money|amount|back)\b/gi;
/** "Ravi for lunch", "Ravi - rent" and "Ravi (rent)" are all Ravi. */
const REASON = /\s+for\b|\s[-–]\s|[,;:(]/i;

/** Who a loan is with, or an empty string when the description names nobody. */
export function personOf(description: string): string {
  const name = description
    .replace(LEND_WORDS, ' ')
    .split(REASON)[0]
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:to|from|by|for)\b\s*)+|\s*\b(?:to|from|by|for)$/gi, '');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export const samePerson = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export interface Balance {
  person: string;
  /** Still to come back. Below zero when they paid more than they were lent. */
  owed: number;
  /** When the oldest loan that isn't settled began. */
  since: string;
}

export interface Loans {
  /** Everyone whose balance isn't zero, largest first. */
  people: Balance[];
  /** Loans and repayments that name nobody, when they don't cancel out. */
  unnamed: { entries: Entry[]; owed: number } | null;
  /** Everything still to come back. Someone who paid extra doesn't lower what others owe. */
  total: number;
}

/** Balances from every month's entries. Anything that isn't a loan is ignored. */
export function loansIn(entries: Entry[]): Loans {
  const groups = new Map<string, Entry[]>();
  // A loan comes before a repayment on the same day, so a balance never dips below zero in between.
  const loans = entries.filter(isLoan)
    .sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
  for (const entry of loans) {
    const key = personOf(entry.description).toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }

  const nobody = groups.get('') ?? [];
  groups.delete('');
  const people = [...groups.values()].map((group): Balance => {
    let owed = 0;
    let since = group[0].date;
    for (const entry of group) {
      if (owed === 0) since = entry.date;
      owed += sum([entry]);
    }
    return { person: personOf(group[group.length - 1].description), owed, since };
  }).filter((p) => p.owed !== 0).sort((a, b) => b.owed - a.owed || a.person.localeCompare(b.person));

  const owedByNobody = sum(nobody);
  return {
    people,
    unnamed: owedByNobody === 0 ? null : { entries: nobody, owed: owedByNobody },
    total: Math.max(0, people.reduce((all, p) => all + Math.max(0, p.owed), owedByNobody)),
  };
}

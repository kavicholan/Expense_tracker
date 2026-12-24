import { categorize, readCategory } from './categories';
import { extractDate, MONTH_PATTERN, shortDate, UNIT_PATTERN } from './dates';
import { findDuplicate, rupees } from './ledger';
import { personOf } from './loans';
import {
  MAX_AMOUNT, MAX_DESCRIPTION, PAYMENTS, type Category, type EntryFields, type Entry, type Kind, type Payment, type Period,
} from './types';

/** An entry being read from a message. Anything unknown is asked for, never guessed. */
export interface Draft {
  id: string;
  /** What the user typed, for quoting back. */
  text: string;
  date: string;
  description: string;
  /** Set when it was picked. Otherwise it comes from the description. */
  category?: Category;
  payment: Payment | null;
  amount: number | null;
  /** Set when the text has several numbers that could be the amount. */
  amountOptions: { amount: number; description: string }[];
  kind: Kind;
  /** It might be a credit card bill payment or a transfer between own accounts. */
  check: 'bill' | 'transfer' | null;
  duplicateOk: boolean;
  earlyOk: boolean;
}

export type Item =
  | { type: 'draft'; draft: Draft }
  | { type: 'skipped'; text: string; reason: string }
  | { type: 'problem'; text: string; message: string };

export type Command =
  | { type: 'report' } | { type: 'list' } | { type: 'new-month' }
  | { type: 'edit'; number: number; rest: string }
  | { type: 'delete'; number: number }
  | { type: 'bad'; message: string };

// ---------- Commands ----------

export function parseCommand(text: string): Command | null {
  const t = text.trim().toLowerCase().replace(/[.!]+$/, '');
  if (t === 'report' || t === 'list') return { type: t };
  if (t === 'new month') return { type: 'new-month' };
  const match = /^(edit|delete)\s+#?(\d+)(?:\s+([\s\S]+))?$/i.exec(text.trim());
  if (match) {
    const number = Number(match[2]);
    if (match[1].toLowerCase() === 'edit') return { type: 'edit', number, rest: match[3]?.trim() ?? '' };
    if (!match[3]) return { type: 'delete', number };
    return { type: 'bad', message: 'Delete one entry at a time, such as "delete 5".' };
  }
  if (/^(edit|delete)$/.test(t)) return { type: 'bad', message: `Say which entry, such as "${t} 5".` };
  return null;
}

// ---------- Reading amounts and payment types ----------

const CARD = '(?:credit\\s*card|cc)';
const GPAY = '(?:g\\s*-?\\s*pay|google\\s*pay)';
const ANY_PAYMENT = `(?<![a-z0-9])(?:${CARD}|${GPAY}|cash)(?![a-z])`;

function readPayment(text: string): Payment {
  if (/^c(?:c|redit)/i.test(text)) return 'CC';
  return /^cash/i.test(text) ? 'Cash' : 'GPay';
}

interface AmountMatch {
  value: number;
  negative: boolean;
  /** Written with ₹, Rs or /-, so it is certainly money. */
  marked: boolean;
  start: number;
  end: number;
}

function findAmounts(text: string): AmountMatch[] {
  const pattern = new RegExp(
    '(?<![^\\s(:=₹])(₹\\s*|rs\\.?\\s*|inr\\s*)?(-)?(\\d+(?:\\.\\d{1,2})?)(k)?'
    + '(\\s*(?:/-|rs\\b\\.?|rupees?\\b|inr\\b|₹))?(?!\\w|[./-]\\d|%)', 'gi');
  return [...text.matchAll(pattern)]
    .map((m) => ({
      value: Math.round(Number(m[3]) * 100) * (m[4] ? 1000 : 1),
      negative: Boolean(m[2]),
      marked: Boolean(m[1] || m[5]),
      start: m.index,
      end: m.index + m[0].length,
    }))
    .filter((a) => a.value > 0 && a.value <= MAX_AMOUNT
      && (a.marked || !new RegExp(`^\\s*${UNIT_PATTERN}\\b`, 'i').test(text.slice(a.end))));
}

/** Removes the comma from 1,200 and 1,20,000, and marks 450,120, which may be two amounts. */
function normalizeNumbers(text: string): string {
  return text
    .replace(/(?<![\d,.])\d{1,2}(?:,\d{2})*,\d{3}(?!\d|,\d)/g, (n) => n.replace(/,/g, ''))
    .replace(/(?<![\d,.])(\d{3}),(\d{3})(?!\d|,\d)/g, '$1\u201A$2');
}

export const AMOUNT_HELP = 'Enter the amount as a number above zero, such as 450 or 49.50.';

/** Reads text that should be an amount and nothing else. */
export function parseAmount(text: string): number | null {
  const normal = normalizeNumbers(text.trim());
  const [found, ...others] = findAmounts(normal);
  if (!found || others.length > 0 || found.negative || without(normal, found).trim() !== '') return null;
  return found.value;
}

const LEADING_FILLER =
  /^(?:(?:paid|pay|spent|spend|gave|bought|for|on|of|at|via|by|using|through|with|from|in|is|was|received|got)\b|[-–:=.,+@()]+)\s*/i;
const TRAILING_FILLER =
  /\s*(?:\b(?:paid|for|on|of|at|via|by|using|through|with|from|in)|[-–:=.,+@(]+)$/i;

function cleanDescription(text: string): string {
  let result = text.replace(/\s+/g, ' ').trim();
  for (let previous = ''; previous !== result;) {
    previous = result;
    result = result.replace(LEADING_FILLER, '').replace(TRAILING_FILLER, '').trim();
  }
  return (result.charAt(0).toUpperCase() + result.slice(1)).slice(0, MAX_DESCRIPTION);
}

const without = (text: string, a: AmountMatch) => `${text.slice(0, a.start)} ${text.slice(a.end)}`;

const removePayments = (text: string) => text.replace(
  new RegExp(`(?:\\b(?:via|by|using|through|with|in|from|on)\\s+(?:my\\s+)?)?${ANY_PAYMENT}`, 'gi'), ' ');

function readAmount(text: string): { amount: number | null; options: Draft['amountOptions']; description: string } {
  const all = findAmounts(text);
  const marked = all.filter((a) => a.marked);
  const candidates = marked.length > 0 ? marked : all;
  if (candidates.length === 1) {
    return { amount: candidates[0].value, options: [], description: cleanDescription(without(text, candidates[0])) };
  }
  return {
    amount: null,
    options: candidates.map((a) => ({ amount: a.value, description: cleanDescription(without(text, a)) })),
    description: cleanDescription(text),
  };
}

// ---------- Things that are not expenses ----------

const REFUND = /\b(?:refund(?:ed|s)?|cashback|reversal|reversed|returned)\b/gi;
const has = (pattern: RegExp, text: string) => new RegExp(pattern.source, 'i').test(text);

/** "Ravi paid back 500", "Ravi paid me back" and "500 paid back by Ravi". "I paid Ravi back" goes the other way, so it isn't one. */
const PAID_BACK = /\s+(?:has\s+)?(?:paid|gave)\s+(?:me\s+)?back\b/i;
const SOMEONE_PAID_BACK = new RegExp(`^(?!(?:i|we)\\s)\\p{L}.*?${PAID_BACK.source}|^back\\s+by\\s`, 'iu');

const FEE = /\b(?:fees?|charges?|penalty)\b/;
const WITHDRAWAL = /\bwithdr(?:aw|ew)\w*|\batm\b/;
const MOVE = /\b(?:transfer(?:red|ring|s)?|moved?|sent|added|deposit(?:ed)?|loaded)\b/;
const OWN_ACCOUNT =
  /\b(?:own|self|between (?:my )?accounts|my (?:\w+ )?(?:account|savings|wallet|bank)|(?:to|into|from) savings)\b/;
const MAYBE_TRANSFER = /\b(?:transfer(?:red|ring|s)?|deposit(?:ed)?)\b/;

const CARD_BILL = new RegExp(
  `\\b${CARD}\\s+(?:bills?|dues?|outstanding|repayments?|statement)\\b`
  + `|\\b(?:bills?|dues?)\\s+(?:of|for|on)\\s+(?:my\\s+)?(?:[a-z]+\\s+)?${CARD}\\b`);
const MAYBE_CARD_BILL = new RegExp(
  `\\b${CARD}\\s+payments?\\b|\\b(?:paid|pay|paying|cleared|settled)\\s+(?:off\\s+)?(?:my\\s+|the\\s+)?${CARD}\\b`);
const CARD_BILL_WORDS = new RegExp(
  `\\b(?:paid|pay|paying|payments?|cleared|settled|full|part|min|minimum|total|dues?|bills?|amount|outstanding`
  + `|repayments?|statement|my|the|of|for|via|by|from|using|through|with|to|on|in|off|hdfc|icici|sbi|axis|kotak`
  + `|amex|idfc|indusind|rbl|bank|card|month|${MONTH_PATTERN})\\b`, 'gi');

type NotExpense = { skip: string } | { check: 'bill' | 'transfer' } | null;

function classify(text: string): NotExpense {
  if (has(WITHDRAWAL, text) && !has(FEE, text)) return { skip: 'Cash withdrawal' };
  if (!has(FEE, text)) {
    if (has(MOVE, text) && has(OWN_ACCOUNT, text)) return { skip: 'Transfer between your own accounts' };
    if (has(MAYBE_TRANSFER, text)) return { check: 'transfer' };
  }
  const definite = has(CARD_BILL, text);
  if (definite || has(MAYBE_CARD_BILL, text)) {
    const leftover = removePayments(text).replace(CARD_BILL_WORDS, ' ').replace(/[^\p{L}]+|\brs\b/giu, '');
    // "CC bill 12000" is a bill payment. "CC bill 900 electricity" may not be, and
    // "paid CC 450 groceries" is a purchase.
    if (definite) return leftover ? { check: 'bill' } : { skip: 'Credit card bill payment' };
    if (!leftover) return { check: 'bill' };
  }
  return null;
}

// ---------- Messages ----------

let draftCount = 0;
const newDraftId = () => `${Date.now().toString(36)}-${draftCount += 1}`;

/** An entry from the form. It goes through the same questions as a typed one. */
export function toDraft(fields: EntryFields): Draft {
  const description = cleanDescription(fields.description) || fields.category;
  return {
    ...fields,
    description,
    id: newDraftId(),
    text: `${fields.payment} ${rupees(fields.amount)} ${description}`,
    amountOptions: [],
    check: null,
    duplicateOk: false,
    earlyOk: false,
  };
}

function parsePiece(text: string, date: string): Item {
  const quoted = text.trim();
  const problem = (message: string): Item => ({ type: 'problem', text: quoted, message });

  if (text.includes('\u201A')) {
    const shown = text.replace(/\u201A/g, ',');
    const [, a, b] = /(\d{3})\u201A(\d{3})/.exec(text)!;
    return {
      type: 'problem', text: shown,
      message: `"${a},${b}" could be one amount or two. Type ${a}${b}, or put a space after the comma.`,
    };
  }

  const special = classify(text);
  if (special && 'skip' in special) return { type: 'skipped', text: quoted, reason: special.skip };

  const payments = new Set([...text.matchAll(new RegExp(ANY_PAYMENT, 'gi'))].map((m) => readPayment(m[0])));
  let body = removePayments(text);
  const amounts = findAmounts(body);
  const words = cleanDescription(amounts.reduceRight(without, body));
  const paidBack = SOMEONE_PAID_BACK.test(words);
  if (paidBack) body = body.replace(/\b(?:has\s+)?(?:paid|gave)\b(?:\s+me\b)?/i, ' ').replace(/\bback\b/i, ' ');

  const refund = paidBack || has(REFUND, text);
  if (!refund && /\b(?:received|credited|got back)\b/i.test(text)) {
    return problem('This looks like money you received. If it is a refund, include the word "refund".');
  }

  if (payments.size === 0 && amounts.length === 0) {
    return problem('I couldn\'t read this as an expense. Try "Cash 60 tea".');
  }
  if (!refund && amounts.some((a) => a.negative)) {
    return problem('The amount is negative. If it is a refund, include the word "refund".');
  }

  const read = readAmount(refund ? body.replace(REFUND, ' ') : body);
  const describe = (description: string) => description || (refund ? 'Refund' : '');
  return {
    type: 'draft',
    draft: {
      id: newDraftId(),
      text: quoted,
      date,
      description: describe(read.description),
      payment: payments.size === 1 ? [...payments][0] : null,
      amount: read.amount,
      amountOptions: read.options.map((o) => ({ ...o, description: describe(o.description) })),
      kind: refund ? 'refund' : 'expense',
      ...(paidBack && { category: 'Lend' as const }),
      check: special?.check ?? null,
      duplicateOk: false,
      earlyOk: false,
    },
  };
}

/** Splits "CC 450 groceries GPay 120 auto", where the separators were left out. */
function splitByPayment(text: string): string[] {
  const matches = [...text.matchAll(new RegExp(ANY_PAYMENT, 'gi'))];
  if (matches.length < 2 || classify(text)) return [text];
  const startsWithOne = text.slice(0, matches[0].index).trim() === '';
  const last = matches[matches.length - 1];
  const endsWithOne = text.slice(last.index + last[0].length).trim() === '';
  if (startsWithOne === endsWithOne) return [text];

  const cuts = startsWithOne
    ? matches.map((m) => m.index)
    : [0, ...matches.slice(0, -1).map((m) => m.index + m[0].length)];
  const pieces = cuts.map((cut, i) => text.slice(cut, cuts[i + 1]).trim());
  const complete = pieces.every((piece) => {
    const { amount, description } = readAmount(removePayments(piece));
    return amount !== null && description !== '';
  });
  return complete ? pieces : [text];
}

const SEPARATOR = new RegExp(
  `[,;]|\\.\\s+(?=${ANY_PAYMENT})|\\s(?:and|&|\\+)\\s+(?=${ANY_PAYMENT}|₹|rs\\.?\\s*\\d)`, 'i');

/**
 * Reads every entry in a message. A date on its own ("Yesterday:") applies to
 * everything after it, a date that starts a line applies to the rest of that line,
 * and a date anywhere else applies only to its own entry.
 */
export function parseMessage(message: string, today: string): Item[] {
  const items: Item[] = [];
  type Current = { date: string } | { problem: string };
  let heading: Current = { date: today };

  const text = normalizeNumbers(
    message
      .replace(/\u00A0/g, ' ')
      .replace(/\bcash\s+back\b/gi, 'cashback')
      .replace(new RegExp(`\\b(${MONTH_PATTERN}\\s+\\d{1,2}(?:st|nd|rd|th)?),\\s*(20\\d{2})\\b`, 'gi'), '$1 $2'));

  for (const line of text.split(/\r?\n/)) {
    let current: Current = heading;
    for (const segment of line.split(SEPARATOR)) {
      const part = segment.trim().replace(/\.$/, '');
      if (!part) continue;
      const found = extractDate(part, today);
      const own: Current | null = found.problem ? { problem: found.problem } : found.date ? { date: found.date } : null;
      const rest = cleanDescription(found.rest) ? found.rest : '';
      if (own && !rest) heading = own;
      if (own && (found.leading || !rest)) current = own;
      if (!rest) {
        if (found.problem) items.push({ type: 'problem', text: part, message: found.problem });
        continue;
      }
      const applied = own ?? current;
      if ('problem' in applied) {
        items.push({ type: 'problem', text: part, message: applied.problem });
        continue;
      }
      for (const piece of splitByPayment(rest)) items.push(parsePiece(piece, applied.date));
    }
  }
  return items;
}

// ---------- Questions ----------

export interface Question {
  field: 'check' | 'amount' | 'payment' | 'description' | 'person' | 'duplicate' | 'early';
  text: string;
  options: string[];
}

export function toFields(draft: Draft): EntryFields | null {
  if (draft.check || !draft.payment || draft.amount === null || !draft.description) return null;
  return {
    date: draft.date,
    description: draft.description,
    category: draft.category ?? categorize(draft.description),
    payment: draft.payment,
    kind: draft.kind,
    amount: draft.amount,
  };
}

/** The next thing to ask before this entry can be recorded, or null when it is ready. */
export function nextQuestion(
  draft: Draft, existing: (EntryFields & { number?: number })[], period: Period, today: string,
): Question | null {
  if (draft.check === 'bill') {
    return { field: 'check', text: `Is "${draft.text}" a credit card bill payment?`, options: ['Yes', 'No'] };
  }
  if (draft.check === 'transfer') {
    return { field: 'check', text: `Is "${draft.text}" between your own accounts?`, options: ['Yes', 'No'] };
  }
  if (draft.amount === null && draft.amountOptions.length > 1) {
    return {
      field: 'amount', text: `Which is the amount in "${draft.text}"?`,
      options: [...new Set(draft.amountOptions.map((o) => rupees(o.amount)))],
    };
  }
  if (draft.amount === null) return { field: 'amount', text: `How much was "${draft.text}"?`, options: [] };
  if (!draft.payment) {
    const what = draft.description ? ` for ${draft.description}` : '';
    const text = draft.kind === 'refund'
      ? `Where did the ${rupees(draft.amount)} refund${what} go?`
      : `How did you pay ${rupees(draft.amount)}${what}?`;
    return { field: 'payment', text, options: [...PAYMENTS] };
  }
  if (!draft.description) {
    return { field: 'description', text: `What was the ${draft.payment} ${rupees(draft.amount)} for?`, options: [] };
  }
  if (toFields(draft)?.category === 'Lend' && !personOf(draft.description)) {
    const text = draft.kind === 'refund'
      ? `Who paid you back ${rupees(draft.amount)}?`
      : `Who did you lend ${rupees(draft.amount)} to?`;
    return { field: 'person', text, options: [] };
  }
  if (!draft.earlyOk && period.previousId && draft.date < period.startsOn) {
    return {
      field: 'early',
      text: `${shortDate(draft.date, today)} is before this list started on ${shortDate(period.startsOn, today)}. Add ${draft.description} here anyway?`,
      options: ['Yes', 'No'],
    };
  }
  const duplicate = draft.duplicateOk ? null : findDuplicate(toFields(draft)!, existing);
  if (duplicate) {
    const which = duplicate.number ? `#${duplicate.number}` : 'one in this message';
    return {
      field: 'duplicate',
      text: `${duplicate.description}, ${duplicate.payment} ${rupees(duplicate.amount)} on ${shortDate(duplicate.date, today)} is already there (${which}). Add it again?`,
      options: ['Yes', 'No'],
    };
  }
  return null;
}

export type Answer = { draft: Draft } | { dropped: string } | null;

/** Applies a reply to a question. Null means the reply doesn't answer it. */
export function answerQuestion(draft: Draft, question: Question, reply: string): Answer {
  const text = reply.trim().replace(/[.!]+$/, '');
  if (/^(?:skip|cancel|ignore)(?: it)?$/i.test(text)) return { dropped: 'Skipped' };
  const yes = /^(?:y|yes|yeah|yep|ok|okay|add(?: it)?)$/i.test(text);
  const no = /^(?:n|no|nope|don'?t(?: add(?: it)?)?)$/i.test(text);

  switch (question.field) {
    case 'check':
      if (yes) {
        return { dropped: draft.check === 'bill' ? 'Credit card bill payment' : 'Transfer between your own accounts' };
      }
      return no ? { draft: { ...draft, check: null } } : null;
    case 'duplicate':
      if (yes) return { draft: { ...draft, duplicateOk: true } };
      return no ? { dropped: 'Duplicate' } : null;
    case 'early':
      if (yes) return { draft: { ...draft, earlyOk: true } };
      return no ? { dropped: 'Belongs to an earlier list' } : null;
    case 'payment': {
      const match = new RegExp(`^${ANY_PAYMENT}$`, 'i').exec(text);
      return match ? { draft: { ...draft, payment: readPayment(match[0]) } } : null;
    }
    case 'amount': {
      const amount = parseAmount(text);
      if (amount === null) return null;
      if (draft.amountOptions.length > 1) {
        const option = draft.amountOptions.find((o) => o.amount === amount);
        return option
          ? { draft: { ...draft, amount: option.amount, description: option.description, amountOptions: [] } }
          : null;
      }
      return { draft: { ...draft, amount } };
    }
    case 'description': {
      const description = cleanDescription(text);
      const isNewEntry = new RegExp(ANY_PAYMENT, 'i').test(text) && findAmounts(normalizeNumbers(text)).length > 0;
      return description && !isNewEntry ? { draft: { ...draft, description } } : null;
    }
    case 'person': {
      const person = personOf(cleanDescription(text));
      const isNewEntry = findAmounts(normalizeNumbers(text)).length > 0;
      return person && !isNewEntry ? { draft: { ...draft, description: person, category: 'Lend' } } : null;
    }
  }
}

// ---------- Edits ----------

/**
 * Reads the part after "edit 5": any mix of amount, payment type, date, category and description.
 * A new description also picks a new category, except on a loan, where it is usually just the name.
 */
export function parseEdit(
  rest: string, today: string, current?: Category,
): { changes: Partial<EntryFields> } | { problem: string } {
  const changes: Partial<EntryFields> = {};
  const describe = (description: string) => {
    changes.description = cleanDescription(description);
    if (current !== 'Lend') changes.category = categorize(changes.description);
  };
  const text = normalizeNumbers(rest.replace(/\bcash\s+back\b/gi, 'cashback'));
  if (text.includes('\u201A')) return { problem: 'Type the amount without a comma.' };

  const named = /^description\s*(?:to|:|=)?\s*(.+)$/i.exec(text);
  if (named) {
    describe(named[1]);
    return { changes };
  }

  const found = extractDate(text, today);
  if (found.problem) return { problem: found.problem };
  if (found.date) changes.date = found.date;

  const payments = new Set([...found.rest.matchAll(new RegExp(ANY_PAYMENT, 'gi'))].map((m) => readPayment(m[0])));
  if (payments.size > 1) return { problem: 'Name only one payment type.' };
  if (payments.size === 1) changes.payment = [...payments][0];

  let body = removePayments(found.rest);
  if (has(REFUND, body)) {
    changes.kind = 'refund';
    body = body.replace(REFUND, ' ');
  }
  const read = readAmount(body);
  if (read.options.length > 1) return { problem: 'I found more than one number. Put ₹ before the amount.' };
  if (read.amount !== null) changes.amount = read.amount;

  let words = read.description;
  const field = /^(?:(?:change|set|make|it|to|amount|payment(?:\s+type)?|type|date|category)\b|[:=]+)\s*|\s*\bto$/i;
  while (field.test(words)) words = words.replace(field, '').trim();
  if (words) {
    const category = readCategory(words);
    if (category) changes.category = category;
    else describe(words);
  }
  if (Object.keys(changes).length === 0) return { problem: 'I couldn\'t tell what to change.' };
  return { changes };
}

export const findEntry = (entries: Entry[], number: number) => entries.find((e) => e.number === number) ?? null;

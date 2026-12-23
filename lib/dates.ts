const pad = (n: number) => String(n).padStart(2, '0');

export function toDateString(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const parts = (date: string) => date.split('-').map(Number) as [number, number, number];
const toUtc = (date: string) => {
  const [y, m, d] = parts(date);
  return Date.UTC(y, m - 1, d);
};

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * 86_400_000).toISOString().slice(0, 10);
}

const daysBetween = (from: string, to: string) => (toUtc(to) - toUtc(from)) / 86_400_000;

function makeDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1) return null;
  if (day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const LONG_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** "23 Dec", with the year added when it differs from today's. */
export function shortDate(date: string, today: string): string {
  const [y, m, d] = parts(date);
  const text = `${d} ${LONG_MONTHS[m - 1].slice(0, 3)}`;
  return date.slice(0, 4) === today.slice(0, 4) ? text : `${text} ${y}`;
}

/** "23 Dec, 4:15 pm" in local time. */
export function dateAndTime(time: number, today: string): string {
  const at = new Date(time);
  return `${shortDate(toDateString(at), today)}, ${at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
}

export function monthName(date: string): string {
  const [y, m] = parts(date);
  return `${LONG_MONTHS[m - 1]} ${y}`;
}

export const MONTH_PATTERN =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?'
  + '|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const FULL_WEEKDAY = '(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)';
const SHORT_WEEKDAY = '(?:sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)';

/** Units that show a number is a quantity: "1/2 kg" is not the 1st of February. */
export const UNIT_PATTERN =
  '(?:kgs?|gms?|grams?|g|kms?|ltrs?|lit(?:er|re)s?|l|ml|dozens?|doz|plates?|pcs?|pieces?|packs?'
  + '|packets?|nos?|days?|weeks?|months?|years?|hrs?|hours?|mins?|minutes?|people|persons?|pax|tickets?|cups?)';

export interface DateMatch {
  date: string | null;
  /** The text with the date removed. */
  rest: string;
  /** The date was the first thing in the text. */
  leading: boolean;
  /** Set when there is a date but it can't be used. */
  problem: string | null;
}

/** Finds one date in the text. Numeric dates are day first, as written in India. */
export function extractDate(text: string, today: string): DateMatch {
  const [thisYear] = parts(today);

  const withoutYear = (month: number, day: number): string | null => {
    const candidate = makeDate(thisYear, month, day);
    // "31 Dec" typed in early January means last year. "25 Dec" typed on the 23rd is
    // a future date, and is reported as one.
    if (!candidate || daysBetween(today, candidate) > 180) return makeDate(thisYear - 1, month, day);
    return candidate;
  };
  const withYear = (year: string | undefined, month: number, day: number) => {
    if (!year) return withoutYear(month, day);
    return makeDate(year.length === 2 ? 2000 + Number(year) : Number(year), month, day);
  };
  const monthIndex = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  // Only years close to now, so "12 Dec 2050 shoes" keeps 2050 as an amount.
  const year = `(${[thisYear - 1, thisYear, thisYear + 1].join('|')})`;

  const weekday = (name: string, last: boolean) => {
    const target = WEEKDAYS.indexOf(name.slice(0, 3).toLowerCase());
    const current = new Date(toUtc(today)).getUTCDay();
    const back = (current - target + 7) % 7;
    return addDays(today, -(back === 0 && last ? 7 : back));
  };

  const patterns: [RegExp, (m: RegExpExecArray) => string | null][] = [
    [/\bday before yesterday\b/i, () => addDays(today, -2)],
    [/\byesterday\b/i, () => addDays(today, -1)],
    [/\btoday\b/i, () => today],
    [/(?<![\d-])(\d{4})-(\d{1,2})-(\d{1,2})(?![\d-])/, (m) => makeDate(+m[1], +m[2], +m[3])],
    [/(?<![\d/-])(\d{1,2})([/-])(\d{1,2})\2(\d{4}|\d{2})(?![\d/-])/, (m) => withYear(m[4], +m[3], +m[1])],
    [new RegExp(`(?<![\\d/.,-])(\\d{1,2})/(\\d{1,2})(?![\\d/-])(?!\\s*${UNIT_PATTERN}\\b)`, 'i'),
      (m) => withoutYear(+m[2], +m[1])],
    [new RegExp(`(?<![\\d.,])(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(${MONTH_PATTERN})\\b\\.?(?:\\s+${year}\\b)?`, 'i'),
      (m) => withYear(m[3], monthIndex(m[2]), +m[1])],
    [new RegExp(`\\b(${MONTH_PATTERN})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d.])\\b(?:\\s+${year}\\b)?`, 'i'),
      (m) => withYear(m[3], monthIndex(m[1]), +m[2])],
    [/\bon\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/i, (m) => {
      const thisMonth = makeDate(thisYear, parts(today)[1], +m[1]);
      if (thisMonth && thisMonth <= today) return thisMonth;
      const [y, month] = parts(addDays(`${today.slice(0, 7)}-01`, -1));
      return makeDate(y, month, +m[1]);
    }],
    [new RegExp(`\\b(last\\s+)?(${FULL_WEEKDAY})\\b`, 'i'), (m) => weekday(m[2], Boolean(m[1]))],
    [new RegExp(`(?:^\\s*|\\bon\\s+|\\b(last)\\s+)(${SHORT_WEEKDAY})\\b`, 'i'),
      (m) => weekday(m[2], Boolean(m[1]))],
  ];

  for (const [pattern, read] of patterns) {
    const match = pattern.exec(text);
    if (!match) continue;
    const before = text.slice(0, match.index).replace(/\b(?:on|dated?)\s*$/i, '');
    const after = text.slice(match.index + match[0].length).replace(/^\s*[:\-–]\s*/, ' ');
    const date = read(match);
    let problem: string | null = null;
    if (!date) problem = `"${match[0].trim()}" isn't a real date.`;
    else if (date > today) problem = `${shortDate(date, today)} is in the future.`;
    return {
      date: problem ? null : date,
      rest: `${before} ${after}`.replace(/\s+/g, ' ').trim(),
      leading: before.trim() === '',
      problem,
    };
  }
  return { date: null, rest: text.trim(), leading: false, problem: null };
}

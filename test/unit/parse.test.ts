import { describe, expect, test } from 'vitest';
import {
  answerQuestion, nextQuestion, parseCommand, parseAmount, parseEdit, parseMessage, toDraft, toFields,
  type Draft,
} from '../../lib/parse';
import type { EntryFields, Period } from '../../lib/types';

const TODAY = '2026-12-23'; // a Wednesday
const period: Period = { id: 'p', startsOn: '2026-12-01', closedOn: null, previousId: null };

/** Compact form: "date payment amount description [category]", or the outcome for anything else. */
const read = (message: string) => parseMessage(message, TODAY).map((item) => {
  if (item.type !== 'draft') return `${item.type}: ${item.type === 'skipped' ? item.reason : item.message}`;
  const { draft } = item;
  const question = nextQuestion(draft, [], period, TODAY);
  if (question) return `ask ${question.field}`;
  const f = toFields(draft)!;
  return `${f.date.slice(5)} ${f.payment} ${f.kind === 'refund' ? '-' : ''}${f.amount / 100} ${f.description} [${f.category}]`;
});

const draftOf = (message: string): Draft => {
  const [item] = parseMessage(message, TODAY);
  if (item.type !== 'draft') throw new Error(`not a draft: ${JSON.stringify(item)}`);
  return item.draft;
};

describe('entries', () => {
  test('the example message', () => {
    expect(read('CC 450 groceries, GPay 120 auto, Cash 60 tea')).toEqual([
      '12-23 CC 450 Groceries [Groceries]',
      '12-23 GPay 120 Auto [Travel]',
      '12-23 Cash 60 Tea [Food]',
    ]);
  });

  test.each([
    ['paid 500 for lunch by gpay', '12-23 GPay 500 Lunch [Food]'],
    ['lunch 200 via google pay with friends', '12-23 GPay 200 Lunch with friends [Food]'],
    ['credit card 1,20,000 laptop', '12-23 CC 120000 Laptop [Shopping]'],
    ['cc1200 shoes', '12-23 CC 1200 Shoes [Shopping]'],
    ['CC Rs.450/- medicine', '12-23 CC 450 Medicine [Health]'],
    ['cash 49.50 milk', '12-23 Cash 49.5 Milk [Groceries]'],
    ['gpay 2k rent', '12-23 GPay 2000 Rent [Bills]'],
    ['cash 2 kg rice 120', '12-23 Cash 120 2 kg rice [Groceries]'],
    ['cash 40 1/2 kg tomato', '12-23 Cash 40 1/2 kg tomato [Groceries]'],
    ['CC 899 bill electricity', '12-23 CC 899 Bill electricity [Bills]'],
    ['paid cc 450 groceries', '12-23 CC 450 Groceries [Groceries]'],
    ['cash 40 bread and butter', '12-23 Cash 40 Bread and butter [Groceries]'],
    ['gpay 300 phone bill', '12-23 GPay 300 Phone bill [Bills]'],
    ['cc 350 movie tickets', '12-23 CC 350 Movie tickets [Entertainment]'],
    ['gpay 500 lent to Ravi', '12-23 GPay 500 Lent to Ravi [Lend]'],
    ['cash 300 lent Ravi for lunch', '12-23 Cash 300 Lent Ravi for lunch [Lend]'],
    ['Ravi paid back 500 GPay', '12-23 GPay -500 Ravi [Lend]'],
    ['gpay 500 Ravi kumar has paid me back', '12-23 GPay -500 Ravi kumar [Lend]'],
    ['yesterday Ravi gave back Cash 200', '12-22 Cash -200 Ravi [Lend]'],
    ['Ravi paid me 500 back GPay', '12-23 GPay -500 Ravi [Lend]'],
    ['GPay 500 paid back by Ravi', '12-23 GPay -500 Ravi [Lend]'],
    ['cash 200 I paid back Ravi', '12-23 Cash 200 I paid back Ravi [Other]'],
    ['GPay 500 lent', 'ask person'],
    ['refund 500 lend GPay', 'ask person'],
    ['paid back 500 Ravi', 'ask payment'],
    ['gpay 70 qwerty', '12-23 GPay 70 Qwerty [Other]'],
  ])('%s', (message, expected) => expect(read(message)).toEqual([expected]));

  test.each([
    ['CC 450 groceries GPay 120 auto'],
    ['450 groceries CC 120 auto GPay'],
    ['CC 450 groceries and GPay 120 auto'],
    ['CC 450 groceries. GPay 120 auto.'],
    ['CC 450 groceries\nGPay 120 auto'],
  ])('separates entries in %j', (message) => expect(read(message)).toEqual([
    '12-23 CC 450 Groceries [Groceries]', '12-23 GPay 120 Auto [Travel]',
  ]));
});

describe('dates', () => {
  test.each([
    ['yesterday cash 60 tea', '12-22'],
    ['cash 60 tea day before yesterday', '12-21'],
    ['12 Dec cash 60 tea', '12-12'],
    ['cash 60 tea on Dec 5th', '12-05'],
    ['5/12 cash 60 tea', '12-05'],
    ['05-12-2026 cash 60 tea', '12-05'],
    ['2026-12-05 cash 60 tea', '12-05'],
    ['Dec 5, 2026 cash 60 tea', '12-05'],
    ['cash 60 tea on 20th', '12-20'],
    ['monday cash 60 tea', '12-21'],
    ['last wednesday cash 60 tea', '12-16'],
  ])('%s', (message, date) => expect(read(message)).toEqual([`${date} Cash 60 Tea [Food]`]));

  test('a leading date covers its line, and a date alone covers the lines after it', () => {
    expect(read('yesterday CC 450 groceries, Cash 60 tea\nCash 20 bus').map((r) => r.slice(0, 5)))
      .toEqual(['12-22', '12-22', '12-23']);
    expect(read('Dec 5:\nCC 450 groceries\nCash 60 tea').map((r) => r.slice(0, 5))).toEqual(['12-05', '12-05']);
    expect(read('CC 450 groceries, Cash 60 tea yesterday, Cash 20 bus').map((r) => r.slice(0, 5)))
      .toEqual(['12-23', '12-22', '12-23']);
  });

  test('last year is used only when the date would be far ahead', () => {
    const [item] = parseMessage('31 Dec cash 60 tea', '2027-01-02');
    expect(item).toMatchObject({ draft: { date: '2026-12-31' } });
  });

  test('impossible and future dates are reported, including for the entries they cover', () => {
    expect(read('30 Feb cash 60 tea, cash 20 bus')).toEqual([
      'problem: "30 Feb" isn\'t a real date.', 'problem: "30 Feb" isn\'t a real date.',
    ]);
    expect(read('25 Dec cash 60 tea')).toEqual(['problem: 25 Dec is in the future.']);
  });
});

describe('never guesses', () => {
  test.each([
    ['120 auto', 'ask payment'],
    ['debit card 120 auto', 'ask payment'],
    ['cash tea', 'ask amount'],
    ['cash 2 pizzas 450', 'ask amount'],
    ['cc 450', 'ask description'],
    ['cc 1200 shoes gpay', 'ask payment'],
    ['transferred 500 to Ravi gpay', 'ask check'],
    ['paid cc 5000', 'ask check'],
    ['cc bill 900 electricity', 'ask check'],
  ])('%s', (message, expected) => expect(read(message)).toEqual([expected]));

  test('the second item does not inherit a payment type', () => {
    expect(read('CC 450 groceries, 200 shoes')[1]).toBe('ask payment');
  });

  test('an ambiguous comma is reported', () => {
    expect(read('CC 450,120 auto')[0]).toMatch(/^problem: "450,120" could be one amount or two/);
  });

  test('text that is not an expense', () => {
    expect(read('hello')[0]).toMatch(/^problem: I couldn't read/);
    expect(read('received 500 from Ravi gpay')[0]).toMatch(/^problem: This looks like money you received/);
    expect(read('got back 500 from Ravi gpay')[0]).toMatch(/^problem: This looks like money you received/);
    expect(read('cc -450 shoes')[0]).toMatch(/^problem: The amount is negative/);
  });
});

describe('not counted', () => {
  test.each([
    ['paid credit card bill 12000 from gpay', 'Credit card bill payment'],
    ['HDFC CC bill 12000', 'Credit card bill payment'],
    ['atm 5000', 'Cash withdrawal'],
    ['withdrew 2000 cash', 'Cash withdrawal'],
    ['cash withdrawal 2000', 'Cash withdrawal'],
    ['transferred 5000 to my savings account', 'Transfer between your own accounts'],
    ['self transfer 5000 gpay', 'Transfer between your own accounts'],
  ])('%s', (message, reason) => expect(read(message)).toEqual([`skipped: ${reason}`]));

  test('fees are still expenses', () => {
    expect(read('cc 25 atm fee')).toEqual(['12-23 CC 25 Atm fee [Other]']);
  });
});

test.each([
  ['refund 200 shoes cc', '12-23 CC -200 Shoes [Shopping]'],
  ['GPay 150 refund for auto', '12-23 GPay -150 Auto [Travel]'],
  ['cc cash back 50', '12-23 CC -50 Refund [Other]'],
  ['cc -450 refund shoes', '12-23 CC -450 Shoes [Shopping]'],
])('refund: %s', (message, expected) => expect(read(message)).toEqual([expected]));

describe('answers', () => {
  const ask = (draft: Draft, existing = [] as Parameters<typeof nextQuestion>[1], p = period) =>
    nextQuestion(draft, existing, p, TODAY);
  const reply = (draft: Draft, text: string) => {
    const answer = answerQuestion(draft, ask(draft)!, text);
    return answer && 'draft' in answer ? answer.draft : answer;
  };

  test('payment, then nothing left to ask', () => {
    const draft = reply(draftOf('120 auto'), 'gpay') as Draft;
    expect(ask(draft)).toBeNull();
    expect(toFields(draft)).toMatchObject({ payment: 'GPay', amount: 12000, description: 'Auto' });
  });

  test('picking between amounts keeps the other number in the description', () => {
    const draft = draftOf('cash 2 pizzas 450');
    expect(ask(draft)!.options).toEqual(['₹2', '₹450']);
    expect(reply(draft, '₹450')).toMatchObject({ amount: 45000, description: '2 pizzas' });
    expect(reply(draft, '99')).toBeNull();
  });

  test('a new entry is not mistaken for an answer', () => {
    expect(reply(draftOf('120 auto'), 'cash 60 tea')).toBeNull();
    expect(reply(draftOf('cash tea'), 'cash 60 coffee')).toBeNull();
    expect(reply(draftOf('cc 450'), 'cash 60 coffee')).toBeNull();
  });

  test('confirming a bill payment drops it, and denying it records it', () => {
    expect(reply(draftOf('cc bill 900 electricity'), 'yes')).toEqual({ dropped: 'Credit card bill payment' });
    const kept = reply(draftOf('cc bill 900 electricity'), 'no') as Draft;
    expect(toFields(kept)).toMatchObject({ payment: 'CC', amount: 90000 });
  });

  test('duplicates are asked about, and skip always works', () => {
    const draft = draftOf('cash 60 evening tea');
    const existing = [{ ...toFields(draftOf('cash 60 tea'))!, number: 3 }];
    const question = ask(draft, existing)!;
    expect(question).toMatchObject({ field: 'duplicate' });
    expect(question.text).toContain('#3');
    expect(answerQuestion(draft, question, 'no')).toEqual({ dropped: 'Duplicate' });
    const kept = answerQuestion(draft, question, 'yes') as { draft: Draft };
    expect(ask(kept.draft, existing)).toBeNull();
    expect(ask(draftOf('cash 60 samosa'), existing)).toBeNull();
    expect(reply(draftOf('120 auto'), 'skip')).toEqual({ dropped: 'Skipped' });
  });

  test('a date before the list started is asked about only after a "new month"', () => {
    const draft = draftOf('30 Nov cash 60 tea');
    expect(ask(draft)).toBeNull();
    expect(ask(draft, [], { ...period, previousId: 'old' })).toMatchObject({ field: 'early' });
  });
});

describe('loans without a name', () => {
  const lent = draftOf('GPay 500 lent');
  const question = nextQuestion(lent, [], period, TODAY)!;

  test('ask who, in words that fit the direction', () => {
    expect(question).toEqual({ field: 'person', text: 'Who did you lend ₹500 to?', options: [] });
    expect(nextQuestion(draftOf('refund 500 lend GPay'), [], period, TODAY)!.text).toBe('Who paid you back ₹500?');
  });

  test.each(['Ravi', 'ravi', 'to Ravi', 'lent to Ravi'])('"%s" answers it', (reply) => {
    const { draft } = answerQuestion(lent, question, reply) as { draft: Draft };
    expect(nextQuestion(draft, [], period, TODAY)).toBeNull();
    expect(toFields(draft)).toMatchObject({ description: 'Ravi', category: 'Lend', amount: 50000, payment: 'GPay' });
  });

  test('a new entry or a reply without a name does not', () => {
    expect(answerQuestion(lent, question, 'Cash 60 tea')).toBeNull();
    expect(answerQuestion(lent, question, 'lent')).toBeNull();
  });
});

describe('commands', () => {
  test.each([
    ['report', { type: 'report' }],
    [' List. ', { type: 'list' }],
    ['New Month', { type: 'new-month' }],
    ['delete #5', { type: 'delete', number: 5 }],
    ['edit 5', { type: 'edit', number: 5, rest: '' }],
    ['edit 5 cash 80', { type: 'edit', number: 5, rest: 'cash 80' }],
  ])('%s', (text, expected) => expect(parseCommand(text)).toEqual(expected));

  test('incomplete commands explain themselves, and entries are not commands', () => {
    expect(parseCommand('delete')).toMatchObject({ type: 'bad' });
    expect(parseCommand('delete 5 6')).toMatchObject({ type: 'bad' });
    expect(parseCommand('cc 200 report printing')).toBeNull();
  });

  test.each([
    ['500', { amount: 50000 }],
    ['to 500', { amount: 50000 }],
    ['cash 80', { payment: 'Cash', amount: 8000 }],
    ['yesterday', { date: '2026-12-22' }],
    ['category food', { category: 'Food' }],
    ['Health', { category: 'Health' }],
    ['category lend', { category: 'Lend' }],
    ['team lunch', { description: 'Team lunch', category: 'Food' }],
    ['description 2 idli', { description: '2 idli', category: 'Food' }],
    ['cc 500 groceries 5 Dec', { payment: 'CC', amount: 50000, category: 'Groceries', date: '2026-12-05' }],
    ['refund', { kind: 'refund' }],
  ])('edit %s', (rest, changes) => expect(parseEdit(rest, TODAY)).toEqual({ changes }));

  test('naming the person on a loan keeps it a loan', () => {
    expect(parseEdit('Ravi', TODAY, 'Lend')).toEqual({ changes: { description: 'Ravi' } });
    expect(parseEdit('description phone for Ravi', TODAY, 'Lend')).toEqual({ changes: { description: 'Phone for Ravi' } });
    expect(parseEdit('category food', TODAY, 'Lend')).toEqual({ changes: { category: 'Food' } });
    expect(parseEdit('Ravi', TODAY, 'Food')).toEqual({ changes: { description: 'Ravi', category: 'Other' } });
  });

  test('unclear edits are reported', () => {
    expect(parseEdit('cc gpay', TODAY)).toHaveProperty('problem');
    expect(parseEdit('2 450', TODAY)).toHaveProperty('problem');
  });
});

describe('the form', () => {
  const picked: EntryFields = { date: TODAY, description: '', category: 'Food', payment: 'Cash', kind: 'expense', amount: 6000 };
  const ask = (fields: EntryFields, existing: (EntryFields & { number: number })[] = []) => nextQuestion(toDraft(fields), existing, period, TODAY);

  test('keeps the picked category, whatever the note says', () => {
    expect(toFields(toDraft({ ...picked, description: 'petrol', category: 'Other' })))
      .toEqual({ ...picked, description: 'Petrol', category: 'Other' });
  });

  test('uses the category as the description when there is no note', () => {
    expect(toFields(toDraft(picked))?.description).toBe('Food');
    expect(ask(picked)).toBeNull();
  });

  test('checks for duplicates and earlier lists like a typed entry', () => {
    expect(ask(picked, [{ ...picked, description: 'Food', number: 3 }])?.field).toBe('duplicate');
    expect(nextQuestion(toDraft({ ...picked, date: '2026-11-30' }), [], { ...period, previousId: 'old' }, TODAY)?.field).toBe('early');
  });

  test('reads amounts, and nothing else', () => {
    expect(['450', ' 49.50 ', '₹1,200', '1,20,000', '2k'].map(parseAmount)).toEqual([45000, 4950, 120000, 12000000, 200000]);
    expect(['', '0', '-50', 'abc', '450 tea', '10 20', '450,120', '1.999'].map(parseAmount)).toEqual(Array(8).fill(null));
  });
});

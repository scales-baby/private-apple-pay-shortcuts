import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findDuplicate, replayKey } from './duplicates.ts';
import type { Logged } from './duplicates.ts';
import { EMAIL_MACROS, EMAIL_TEMPLATES, EXPLAINED, FOREIGN, KNOWN_SENTENCES, LEAD, NOT_ONE_PAYMENT, NOT_SENT, OWN, REFERENCE, parsePayNowEmail } from './paynow.ts';
import type { PayNowSpend } from './paynow.ts';
import type { Rejection } from './parser.ts';

const root = new URL('../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
type Row = { id: string; subject: string; text: string; receivedAt?: string | null };
const spends: (Row & { expect: PayNowSpend })[] = JSON.parse(read('vectors/paynow-spends.json'));
const ignored: (Row & { reason: Rejection })[] = JSON.parse(read('vectors/paynow-ignored.json'));
const parse = (v: Row, text = v.text) => parsePayNowEmail({ subject: v.subject, body: text, ...(v.receivedAt ? { receivedAt: new Date(v.receivedAt) } : {}) });

for (const v of spends) {
  test(`PayNow email: ${v.id}`, () => assert.deepEqual(parse(v), { ok: true, spend: v.expect }));
}

for (const v of ignored) {
  // Exact equality: the result is a reason and nothing else.
  test(`ignored email: ${v.id}`, () => assert.deepEqual(parse(v), { ok: false, reason: v.reason }));
}

test('a one-time code dropped anywhere into a real email rejects it', () => {
  for (const v of spends) {
    const words = v.text.split(' ');
    for (const phrase of ['OTP 482913', 'your code is 482913', 'Use 482913 to complete this']) {
      for (let i = 0; i <= words.length; i++) {
        const text = [...words.slice(0, i), phrase, ...words.slice(i)].join(' ');
        assert.deepEqual(parse(v, text), { ok: false, reason: 'security' }, text);
      }
    }
  }
});

test('a bare code dropped anywhere into a real email never reaches the output', () => {
  let accepted = 0;
  for (const v of spends) {
    for (const code of ['482913', '482 913', '48291376', '7351']) {
      for (let i = 0; i <= v.text.length; i++) {
        const result = parse(v, `${v.text.slice(0, i)} ${code} ${v.text.slice(i)}`);
        if (!result.ok) continue;
        accepted++;
        for (const field of Object.values(result.spend)) assert.ok(!(field ?? '').replace(/\D/g, '').includes(code.replace(/\D/g, '')), JSON.stringify(result));
      }
    }
  }
  assert.ok(accepted > 100, 'the test must exercise accepted emails');
});

test('a real payment turned into incoming money is never logged', () => {
  for (const v of spends) {
    for (const line of ['You have received SGD 5.00 via PayNow.', "You've received a transfer"]) {
      assert.deepEqual(parse(v, `${line}\n${v.text}`), { ok: false, reason: 'not-a-spend' }, v.id);
      assert.deepEqual(parse({ ...v, subject: line }), { ok: false, reason: 'not-a-spend' }, v.id);
    }
  }
});

test('an email cut off part way is read in full or not at all', () => {
  for (const v of spends) {
    for (let i = 0; i < v.text.length; i++) {
      const result = parse(v, v.text.slice(0, i));
      if (result.ok) assert.equal(result.spend.amount, v.expect.amount, v.text.slice(0, i));
    }
  }
});

test('the sentences excused from the security check hold no digits', () => {
  for (const sentence of KNOWN_SENTENCES) assert.doesNotMatch(sentence, /[0-9]|\\d|\\w|\.\*/);
});

test('long hostile emails finish quickly', () => {
  const started = performance.now();
  for (const piece of ['a ', '1', '\n', 'to ', '1,', 'we refer to ', 'description: ', 'you made a paynow transfer of sgd 1.00 to ']) {
    for (const start of ['', 'We refer to your PAYNOW dated 18 Nov. ', 'You made a PayNow transfer of SGD 1.00 to ', 'The following PayNow transfer has been made to ']) {
      parsePayNowEmail({ subject: '', body: (start + piece.repeat(8000)).slice(0, 8000) });
    }
  }
  assert.ok(performance.now() - started < 4000);
});

test('the Swift email parser holds the same patterns', () => {
  const inSwift = [...read('swift/Sources/BankAlertParser/PayNowEmailParser.swift').matchAll(/#"(.*?)"#/g)].map((m) => m[1]);
  assert.deepEqual(inSwift, [
    ...KNOWN_SENTENCES, ...NOT_SENT, ...NOT_ONE_PAYMENT, LEAD, FOREIGN, OWN, REFERENCE, ...EXPLAINED, ...EMAIL_MACROS.map((m) => m[1]), ...EMAIL_TEMPLATES.map((x) => x.pattern),
  ]);
});

// Duplicates.
const paid = { bank: 'DBS', amount: '12.50', currency: 'SGD', reference: 'IP100000000000000003' };
const at = (time: string) => new Date(`2026-12-10T${time}+08:00`);
const row = (time: string, more: Partial<Logged> = {}): Logged => ({ amount: '12.50', currency: 'SGD', at: at(time), ...more });

test('the same email twice gives the same key, and a different payment gives another', () => {
  // Fixed here and in the Swift tests, so both languages agree.
  assert.equal(replayKey(paid), '9f78b028edc9b9c1');
  assert.equal(replayKey({ ...paid, amount: '012.5', reference: paid.reference.toLowerCase() }), replayKey(paid));
  const others = [{ ...paid, amount: '12.51' }, { ...paid, bank: 'UOB' }, { ...paid, reference: 'IP100000000000000004' }].map(replayKey);
  assert.equal(new Set([replayKey(paid), ...others]).size, 4);
  assert.equal(replayKey({ ...paid, reference: null }), null);
});

test('only a matching bank reference counts as the same payment', () => {
  const key = replayKey(paid);
  assert.equal(findDuplicate(row('14:32:00', { key }), [row('09:00:00', { key })]), 'same');
  assert.equal(findDuplicate(row('14:32:00', { key }), [row('14:32:00'), row('14:32:00', { key })]), 'same');
  // Two coffees, one minute apart, each with its own reference.
  assert.equal(findDuplicate(row('14:32:00', { key }), [row('14:31:00', { key: 'ffffffffffffffff' })]), 'new');
});

test('the same amount near an Apple Pay tap or a bank alert is only ever possible', () => {
  assert.equal(findDuplicate(row('14:32:00'), []), 'new');
  assert.equal(findDuplicate(row('14:32:00', { key: replayKey(paid) }), [row('14:30:00')]), 'possible');
  assert.equal(findDuplicate(row('14:32:00'), [row('14:35:00', { amount: '12.5' })]), 'possible');
  assert.equal(findDuplicate(row('14:32:00'), [row('14:35:01')]), 'new');
  assert.equal(findDuplicate(row('14:32:00'), [row('14:28:59')]), 'new');
  assert.equal(findDuplicate(row('14:32:00'), [row('14:32:00', { amount: '12.05' })]), 'new');
  assert.equal(findDuplicate(row('14:32:00'), [row('14:32:00', { currency: 'USD' })]), 'new');
  assert.equal(findDuplicate(row('14:32:00'), [row('14:32:00', { at: new Date('unknown') })]), 'possible');
});

// The Shortcuts patterns and test messages are read straight from the guide.
const guide = read('docs/singapore-paynow-setup.md');
const pattern = (name: string) => {
  const found = guide.match(new RegExp(`<!-- pattern: ${name} -->\\n\`\`\`text\\n\\(\\?i\\)(.*)\\n\`\`\``))?.[1];
  assert.ok(found, name);
  return new RegExp(found, 'iu');
};
const [stop, dbs, uob, ocbc] = ['PayNow stop', 'DBS and POSB email', 'UOB email', 'OCBC email'].map(pattern) as [RegExp, RegExp, RegExp, RegExp];
/** What the Shortcut would save, or null when it stops. */
const shortcut = (text: string, only = [dbs, uob, ocbc]) => {
  if (stop.test(text)) return null;
  const [, amount, payee] = only.map((r) => text.match(r)).find(Boolean) ?? [];
  return amount && payee ? { amount: amount.replaceAll(',', ''), payee } : null;
};

test('the Shortcut reads the sample emails with the right pattern only', () => {
  for (const v of spends) {
    const own = { DBS: dbs, UOB: uob, OCBC: ocbc }[v.expect.bank as 'DBS' | 'UOB' | 'OCBC'];
    const saved = shortcut(v.text, [own]);
    assert.equal(saved?.amount, v.expect.amount, v.id);
    // It keeps a last full stop, and leaves out words in brackets.
    assert.equal(saved?.payee.replace(/\s+/g, ' ').replace(/\.$/, ''), v.expect.payee?.replace(/ \(EAST\)$/, ''), v.id);
    assert.equal(shortcut(v.text, [dbs, uob, ocbc].filter((r) => r !== own)), null, v.id);
  }
});

test('the Shortcut saves nothing from the ignored emails', () => {
  // The Shortcut can't see a second payment, a forward, a stray code or a second
  // currency. None of those puts a code or incoming money in the file.
  const beyondIt = ['code-in-the-subject', 'code-after-a-payment', 'code-before-a-payment', 'code-as-a-short-reference', 'code-inside-a-known-sentence', 'overseas-both-currencies',
    'foreign-currency-symbol', 'zero-amount', 'bad-grouping', 'two-payments', 'forwarded', 'forwarded-in-the-body', 'too-long'];
  for (const v of ignored) {
    const saved = shortcut(v.text);
    if (!beyondIt.includes(v.id)) assert.equal(saved, null, v.id);
    else assert.doesNotMatch(JSON.stringify(saved), /482913/, v.id);
  }
});

test('a bare code dropped into a sample email is never saved by the Shortcut', () => {
  for (const v of spends) {
    for (const code of ['482913', '482 913', '482-913', '7351']) {
      for (let i = 0; i <= v.text.length; i++) {
        const saved = shortcut(`${v.text.slice(0, i)} ${code} ${v.text.slice(i)}`);
        if (saved) assert.ok(!`${saved.amount} ${saved.payee}`.replace(/\D/g, '').includes(code.replace(/\D/g, '')), JSON.stringify(saved));
      }
    }
  }
});

test('the test messages in the guide do what the guide says', () => {
  const samples = [...guide.matchAll(/<!-- sample: (.+?) -->\n```text\n([\s\S]*?)\n```/g)].map((m) => [m[1], m[2]!] as const);
  assert.deepEqual(samples.map(([name]) => name), ['DBS', 'UOB', 'OCBC', 'incoming']);
  for (const [name, text] of samples) {
    const result = parsePayNowEmail({ subject: 'PayNow test', body: text });
    if (name === 'incoming') {
      assert.deepEqual(result, { ok: false, reason: 'not-a-spend' });
      assert.equal(shortcut(text), null);
    } else {
      assert.ok(result.ok && result.spend.bank === name && result.spend.amount === '1.23', name);
      assert.deepEqual(shortcut(text), { amount: '1.23', payee: 'SAMPLE KOPI' });
    }
  }
});

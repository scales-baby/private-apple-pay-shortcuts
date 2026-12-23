import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HARMLESS_TAIL, MACROS, NOT_A_SPEND, SCRUB, SECURITY, SQUEEZED, TEMPLATES, parseBankAlert } from './parser.ts';
import type { Bank, Rejection, Spend } from './parser.ts';

const root = new URL('../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const spends: { id: string; text: string; hint: Bank | null; expect: Spend }[] = JSON.parse(read('vectors/spends.json'));
const codes: { id: string; text: string; code: string }[] = JSON.parse(read('vectors/otp-rejection.json'));
const others: { id: string; text: string; hint: Bank | null; reason: Rejection }[] = JSON.parse(read('vectors/not-a-spend.json'));
const hints = [undefined, 'DBS', 'OCBC', 'UOB', 'Chase', 'Monzo'] as const;

for (const v of spends) {
  test(`spend: ${v.id}`, () => {
    assert.deepEqual(parseBankAlert(v.text, v.hint ?? undefined), { ok: true, spend: v.expect });
  });
}

for (const v of codes) {
  test(`one-time code: ${v.id}`, () => {
    assert.ok(v.text.includes(v.code), 'the vector must contain its code');
    // Exact equality: the result is a reason and nothing else.
    assert.deepEqual(parseBankAlert(v.text), { ok: false, reason: 'security' });
    for (const hint of hints) {
      const result = parseBankAlert(v.text, hint);
      // Naming the wrong bank can reject a message before its digits are checked.
      assert.ok(!result.ok && ['security', 'unrecognised'].includes(result.reason));
      assert.deepEqual(Object.keys(result), ['ok', 'reason']);
    }
  });
}

for (const v of others) {
  test(`not a spend: ${v.id}`, () => {
    assert.deepEqual(parseBankAlert(v.text, v.hint ?? undefined), { ok: false, reason: v.reason });
  });
}

test('a code phrase dropped anywhere into a real alert rejects the whole alert', () => {
  const phrases = ['OTP 482913', 'your code is 482913', 'one-time password 482913', 'Use 482913 to complete this', 'PIN: 482913'];
  let checked = 0;
  for (const v of spends) {
    const words = v.text.split(' ');
    for (const phrase of phrases) {
      for (let i = 0; i <= words.length; i++) {
        const text = [...words.slice(0, i), phrase, ...words.slice(i)].join(' ');
        assert.deepEqual(parseBankAlert(text, v.hint ?? undefined), { ok: false, reason: 'security' }, text);
        checked++;
      }
    }
  }
  assert.ok(checked > 1000);
});

test('a bare code with no warning words never reaches the output', () => {
  let accepted = 0;
  for (const v of spends) {
    for (const code of ['482913', '482 913', '482-913', '4 8 2 9 1 3', '48291376', '7351']) {
      for (let i = 0; i <= v.text.length; i++) {
        const result = parseBankAlert(`${v.text.slice(0, i)} ${code} ${v.text.slice(i)}`, v.hint ?? undefined);
        if (!result.ok) continue;
        accepted++;
        const digits = Object.values(result.spend).map((field) => (field ?? '').replace(/\D/g, ''));
        for (const field of digits) assert.ok(!field.includes(code.replace(/\D/g, '')), JSON.stringify(result));
      }
    }
  }
  assert.ok(accepted > 100, 'the test must exercise accepted alerts');
});

test('long hostile input finishes quickly', () => {
  const started = performance.now();
  for (const piece of ['a ', '1', 'o ', 'DBS ', 'at ', '1,', 'use a ', 'valid ']) {
    parseBankAlert(piece.repeat(2000).slice(0, 2000));
    parseBankAlert(`Your UOB Card ending 1234 was charged SGD 1.00 at ${piece.repeat(900)}`.slice(0, 2000));
  }
  assert.ok(performance.now() - started < 2000);
});

test('the Swift parser holds the same patterns', () => {
  const swift = read('swift/Sources/BankAlertParser/BankAlertParser.swift');
  const inSwift = [...swift.matchAll(/#"(.*?)"#/g)].map((m) => m[1]);
  assert.deepEqual(inSwift, [...SECURITY, ...SQUEEZED, ...NOT_A_SPEND, ...HARMLESS_TAIL, ...SCRUB, ...MACROS.map((m) => m[1]), ...TEMPLATES.map((x) => x.pattern)]);
});

// The patterns people paste into Shortcuts are read straight from the guide.
const guide = read('recipes/bank-alerts.md');
const pattern = (name: string, page = guide) => {
  const found = page.match(new RegExp(`<!-- pattern: ${name} -->\\n\`\`\`text\\n(.*)\\n\`\`\``))?.[1];
  assert.ok(found, name);
  return new RegExp(found.replace('(?i)', ''), found.startsWith('(?i)') ? 'iu' : 'u');
};
const clean = (text: string) => text.replaceAll(new RegExp(pattern('emoji').source, 'gu'), '').trim();

const bankPatterns = ['singapore', 'chase', 'monzo'];
/** What the Shortcut would save, or null when it stops. */
const shortcut = (raw: string) => {
  const text = clean(raw);
  if (pattern('codes').test(text) || pattern('not a spend').test(text)) return null;
  for (const name of bankPatterns) {
    const [, currency, amount, shop] = text.match(pattern(name)) ?? [];
    if (currency && amount && shop) return { amount: amount.replaceAll(',', ''), shop: shop.replaceAll(new RegExp(pattern('clean').source, 'gu'), '') };
  }
  return null;
};

test('the Shortcuts codes pattern stops every one-time code vector', () => {
  for (const v of codes) assert.match(clean(v.text), pattern('codes'), v.id);
});

test('the Shortcut saves nothing that is not a spend', () => {
  // Real spends that the parser turns down for reasons a Shortcut doesn't have:
  // message length, the bank hint, and "SGD 1,288" written without cents.
  const spendsHere = ['too-long', 'wrong-hint', 'bankless-wording-without-hint', 'four-digits-no-cents'];
  for (const v of others.filter((x) => !spendsHere.includes(x.id))) {
    assert.equal(shortcut(v.text), null, v.id);
  }
});

test('the Shortcut reads the sample alerts, apart from the limits the guide lists', () => {
  // Kept apart: "WHAT IF CAFE" and "SGD 005.00" read slightly differently here.
  const skipped = ['dbs-field-list', 'uob-store-number', 'chase-credit-push', 'monzo-short', 'payee-with-if', 'leading-zeros'];
  for (const v of spends.filter((x) => !skipped.includes(x.id) && !x.id.startsWith('payee-holds-'))) {
    assert.deepEqual(shortcut(v.text), { amount: v.expect.amount, shop: v.expect.payee }, v.id);
  }
  for (const v of spends.filter((x) => x.id.startsWith('payee-holds-'))) assert.equal(shortcut(v.text), null, v.id);
});

test('a bare code dropped into a sample alert is never saved by the Shortcut', () => {
  for (const v of spends) {
    for (const code of ['482913', '482 913', '482-913', '482 - 913', 'KX7Q2M']) {
      for (let i = 0; i <= v.text.length; i++) {
        const text = `${v.text.slice(0, i)} ${code} ${v.text.slice(i)}`;
        const saved = shortcut(text);
        if (saved) assert.ok(!/4.{0,3}8.{0,3}2.{0,3}9|KX7Q2M/.test(`${saved.amount} ${saved.shop}`), text);
      }
    }
  }
});

test('a shop name cannot break its CSV cell or start a formula', () => {
  const pages = ['recipes/ios-27-shared-automation.md', 'recipes/ios-26-hand-built.md', 'recipes/bank-alerts.md', 'docs/singapore-paynow-setup.md'];
  for (const page of pages) {
    const regex = new RegExp(pattern('clean', read(page)).source, 'gu');
    for (const [raw, want] of [['=SUM(1)"\nSHOP, SG', 'SUM(1)SHOP, SG'], ['"=SUM(1)"', 'SUM(1)'], ['\n\t=1+1', '1+1'], ['7-DEMO MART', '7-DEMO MART']] as const) {
      assert.equal(raw.replaceAll(regex, ''), want);
    }
  }
});

test('both languages know the same currencies and limits', () => {
  const ts = read('typescript/parser.ts');
  const swift = read('swift/Sources/BankAlertParser/BankAlertParser.swift');
  const marks = (text: string) => [...text.matchAll(/["']?([A-Z]{0,2}[$£€]|RM)["']?: ["']([A-Z]{3})["']/g)].map((m) => `${m[1]}=${m[2]}`);
  assert.equal(marks(ts).length, 12);
  assert.deepEqual(marks(swift), marks(ts));
  for (const same of [/(SGD USD GBP[A-Z ]+)/, /(аaвb.*?)["']/u, /(?:MAX_LENGTH|maxLength) = (\d+)/, /(?:NO_MINOR_UNITS|noMinorUnits).*?\[(.*?)\]/, /units\.(?:length|count) (> 9|<= 9)/]) {
    const [a, b] = [ts, swift].map((text) => text.match(same)?.[1]?.replaceAll('"', "'").replace('<=', '>'));
    assert.ok(a);
    assert.equal(a, b);
  }
});

// Turns the text of a bank alert into a spend, or throws the text away.
// One file, no dependencies, no network, no logging.
//
// Three gates, in this order:
//   1. SECURITY   anything that hints at a one-time code is dropped, whole.
//   2. TEMPLATES  only wording we know, matched from the first character.
//   3. DIGITS     a run of digits after the spend rejects the message, and one
//                 inside the payee name is cut out.
//
// Losing a real alert costs you ten seconds of typing. Keeping a code could
// cost you an account. When in doubt, this file drops the message.
//
// swift/Sources/BankAlertParser/BankAlertParser.swift is the same thing in
// Swift. The test suite fails if the two pattern lists drift apart.
//
// paynow.ts reuses these gates for PayNow emails.

export type Bank = 'DBS' | 'OCBC' | 'UOB' | 'Chase' | 'Monzo';

export interface Spend {
  bank: Bank;
  kind: 'card' | 'transfer';
  /** Decimal text such as "1234.50". Never a float. */
  amount: string;
  /** ISO 4217 code. */
  currency: string;
  /** Shop or person. Null when nothing readable was left after scrubbing. */
  payee: string | null;
  cardLast4: string | null;
}

export type Rejection =
  | 'security' // smells like a one-time code or a sign-in message
  | 'not-a-spend' // declined, refunded, incoming, not yet charged
  | 'unrecognised' // wording we do not know
  | 'unclear-amount'; // a number or currency that could be read two ways

/** A rejection never carries any part of the message. */
export type Result = { ok: true; spend: Spend } | { ok: false; reason: Rejection };

const MAX_LENGTH = 2000;

// Matched against folded text: lower case, no accents, single spaces.
export const SECURITY: readonly string[] = [
  String.raw`(?<![a-z])[o0][^a-z0-9]{0,3}t[^a-z0-9]{0,3}ps?(?![a-z])|otps?(?![a-z])`,
  String.raw`(?<![a-z])one[^a-z0-9]{0,3}time|single[^a-z0-9]?use`,
  String.raw`pass[^a-z0-9]{0,3}(?:code|word|phrase|key)|p[a@4]ssw[o0]rd`,
  String.raw`c[o0]d[e3]s?(?![a-z])|(?<![a-z])kod[eu]?(?![a-z])`,
  String.raw`(?<![a-z])(?:pin|tac|cvv|cvc|csc|mfa|2fa)s?(?![a-z])|(?<![a-z])[a-z]?tan:? (?:is |lautet )?[0-9]`,
  // The same words with gaps: "c o d e", "P.I.N".
  String.raw`(?<![a-z0-9])(?:c[^a-z0-9]{1,3}[o0][^a-z0-9]{1,3}d[^a-z0-9]{1,3}[e3]|p[^a-z0-9]{1,3}i[^a-z0-9]{1,3}n|t[^a-z0-9]{1,3}a[^a-z0-9]{1,3}c)(?![a-z])`,
  String.raw`(?:two|2|multi)[^a-z0-9]?(?:factor|step)|3[^a-z0-9]?d[^a-z0-9]?secure`,
  String.raw`(?:security|confirmation|activation|secret|signing|temporary|challenge) (?:number|no|digits)`,
  String.raw`authenticat|verif(?:y|ied|ication)|authori[sz](?:ation|ing)|approv(?:e|al)(?![a-z])`,
  // "If you did not authorise this" closes many honest alerts, so it is allowed.
  String.raw`(?<!not )(?<!n't )(?<!never )(?<!not make or )(?<![a-z])authori[sz]e(?![a-z])`,
  String.raw`(?:do not|don't|dont|never|not to)(?: ever)? (?:share|disclose|reveal|forward|give|tell|send)`,
  String.raw`(?<![a-z])(?:use|enter|key in|input|type|submit|quote|provide):? (?:[a-z]+ ){0,3}[0-9](?:[ -]?[0-9]){3,7}(?![0-9])`,
  String.raw`[0-9]{3,8} (?:is|as) your|(?<![a-z])to (?:complete|confirm|finish|finali[sz]e|proceed|validate|continue)(?![a-z])`,
  String.raw`(?:valid|expir(?:es?|ing|y))[^.]{0,20}(?:[0-9]|(?<![a-z])(?:a|one|few)) ?(?:min|sec)`,
  String.raw`(?<![a-z])(?:log|sign)(?:ging|ged|ing|ed)?[^a-z0-9]?(?:in|on with)(?![a-z])`,
  String.raw`(?<![a-z])(?:codigo|clave|contrasena|codice|senha|mot de passe|sandi|pengesahan|kata laluan|jangan (?:kongsi|beri|berikan|dedahkan))(?![a-z])|kennwort|engangs`,
  String.raw`验证码|驗證碼|校验码|校驗碼|动态码|動態碼|密码|密碼|口令|一次性|认证码|認證碼|確認番号|認証|暗証|ワンタイム|인증|비밀번호|รหส|koд|пapoль|رمز|ओटीपी|קוד`,
  // Digits in any form other than 0 to 9: other scripts, circled, keycap, Han.
  String.raw`(?![0-9])\p{Nd}|[\p{No}\p{Nl}\p{Me}]|[〇零一二三四五六七八九]{3}`,
];

// Matched against folded text with everything but letters and digits removed,
// so "p.a.s.s w.o.r.d" does not slip through.
export const SQUEEZED: readonly string[] = [
  String.raw`password|passcode|onetimep|onetimecode|verificationcode|securitycode`,
];

export const NOT_A_SPEND: readonly string[] = [
  String.raw`(?<![a-z])(?:declined|unsuccessful|rejected|failed|blocked|denied|void(?:ed)?|cancell?ed|revers(?:ed|al)|refund(?:s|ed)?|credited|incoming)(?![a-z])`,
  String.raw`not (?:been )?(?:successful|completed|processed)|(?:was|were|been|is) not (?:been )?(?:approved|authori[sz]ed)|could not be|you(?: have|'ve)? received`,
  String.raw`(?:will|to|about to) be (?:charged|deducted|debited|billed|paid|processed)|(?:is|payment|due) due(?![a-z])`,
  String.raw`(?:reply|respond|text) (?:with )?(?:yes|no|y|n|1|2)(?![a-z0-9])`,
  // Still waiting for you to say yes.
  String.raw`(?<![a-z])(?:tap to|to allow|waiting for|awaiting|needs? your|is this you|accept or|open [a-z]+ to)(?![a-z])`,
];

// Digits allowed after a matched spend: a phone number to call, or money.
// Any other run of four or more is treated as a code.
export const HARMLESS_TAIL: readonly string[] = [
  String.raw`(?:call|hotline|tel|phone|contact)(?: (?:us|our|now|at|on|24/7|fraud|hotline)){0,6}:? ?\+?[0-9](?:[ -]?[0-9]){6,13}(?![0-9])|[0-9][0-9,]*\.[0-9]{2}(?![0-9])`,
];

// Removed from a payee: words that mix digits and letters like "KX7Q2M", then
// four or more digits, however they are spaced.
export const SCRUB: readonly string[] = [
  String.raw`(?<![\p{L}\p{N}])(?=[\p{L}\p{N}]{5})\p{L}*[0-9]+\p{L}+[0-9][\p{L}\p{N}]*`,
  String.raw`[0-9](?:[^\p{L}\p{N}]{0,3}[0-9]){3,}`,
];

// {MACROS} are expanded once, below. Named groups: cur, num, card, payee.
export const MACROS: readonly (readonly [string, string])[] = [
  ['{PRE}', String.raw`^(?:(?:dbs|posb|dbs/posb|ocbc|uob|chase|monzo)(?: [a-z]+){0,2} ?[:-] ?)?(?:(?:card )?transaction alert ?[:-] ?)?(?:dear [a-z/ ]{2,30}, ?)?`],
  ['{AMT}', String.raw`(?<cur>[a-z]{1,2}\$|\$|£|€|[a-z]{3}|rm) ?(?<num>[0-9][0-9,]*(?:\.[0-9]{2})?)(?![0-9,.])`],
  ['{CARD}', String.raw`(?<card>[0-9]{4})(?![0-9])`],
  ['{PAYEE}', String.raw`(?<payee>[^\n]{2,60}?)`],
  ['{WHEN}', String.raw`(?:[0-9]{1,2}(?:[/-][0-9]{1,2}(?:[/-](?:20)?[0-9]{2})?| ?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}(?: (?:20)?[0-9]{2}(?![0-9:]))?)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6} [0-9]{1,2}(?:,? 20[0-9]{2})?)(?:,? (?:at )?[0-9]{1,2}[:.][0-9]{2}(?: ?[ap]m)?(?: \(?[a-z]{2,4}\)?)?)?`],
  // Where a date ends, and where a payee ends when it is the last field.
  ['{STOP}', String.raw`(?=[ .,;\n]|$)`],
  ['{END}', String.raw`(?=$|\n|\.$|\.\n|;|, if |\. (?:if|call|not|didn't|for|please|contact|thank|avail|view)(?![a-z])|(?<! st)(?<! dr)(?<! mr)(?<! mrs)(?<! mt)(?<! no)(?<! co)(?<! pte)(?<![ .][a-z])\. )`],
];

export interface Template {
  bank: Bank;
  kind: Spend['kind'];
  /** True when the wording does not name the bank, so the caller must. */
  needsHint: boolean;
  pattern: string;
}

const t = (bank: Bank, kind: Spend['kind'], needsHint: boolean, pattern: string): Template => ({ bank, kind, needsHint, pattern });

export const TEMPLATES: readonly Template[] = [
  t('DBS', 'card', false, String.raw`{PRE}a transaction of {AMT} was made with your (?:dbs/posb|dbs|posb)(?: [a-z]+){0,2} card ending {CARD} on {WHEN} at {PAYEE}{END}`),
  t('DBS', 'card', false, String.raw`{PRE}your (?:dbs/posb|dbs|posb)(?: [a-z]+){0,2} card ending {CARD} was used for {AMT} on {WHEN} at {PAYEE}{END}`),
  t('DBS', 'card', false, String.raw`^(?:card )?transaction alert\ndate & time: {WHEN}\namount: {AMT}\nfrom: (?:dbs/posb|dbs|posb) card ending {CARD}\nto: {PAYEE}{END}`),
  t('DBS', 'transfer', false, String.raw`^(?:dbs/posb|dbs|posb)(?: alert)? ?[:-] ?you made a paynow transfer of {AMT} to {PAYEE} on {WHEN}{STOP}`),
  t('OCBC', 'card', false, String.raw`{PRE}your ocbc(?: [a-z]+| [0-9]{3}){0,3} card ending {CARD} was used for {AMT} at {PAYEE} on {WHEN}{STOP}`),
  t('OCBC', 'card', false, String.raw`^ocbc(?: alert)? ?[:-] ?your card ending {CARD} was charged {AMT} at {PAYEE} on {WHEN}{STOP}`),
  t('OCBC', 'transfer', false, String.raw`^ocbc(?: alert)? ?[:-] ?you have sent {AMT} via paynow to {PAYEE} on {WHEN}{STOP}`),
  t('UOB', 'card', false, String.raw`{PRE}a transaction of {AMT} was made with your uob(?: [a-z]+){0,2} card ending {CARD} on {WHEN} at {PAYEE}{END}`),
  t('UOB', 'card', false, String.raw`{PRE}your uob(?: [a-z]+){0,2} card ending {CARD} was charged {AMT} at {PAYEE}(?: on {WHEN})?{END}`),
  t('Chase', 'card', false, String.raw`^chase(?: [a-z]+){0,4}(?: \(\.{3}{CARD}\))? ?: ?you made an? {AMT} transaction with {PAYEE} on {WHEN}{STOP}`),
  t('Chase', 'card', true, String.raw`^you made an? {AMT} transaction with {PAYEE} on {WHEN}{STOP}`),
  t('Chase', 'card', false, String.raw`^chase acct {CARD} ?: ?your {AMT} debit card transaction to {PAYEE} on {WHEN}{STOP}`),
  t('Monzo', 'card', false, String.raw`^monzo ?: ?you (?:spent|paid) {AMT} at {PAYEE}{END}`),
  t('Monzo', 'card', true, String.raw`^you (?:spent|paid) {AMT} at {PAYEE}{END}`),
  t('Monzo', 'card', true, String.raw`^{AMT} (?:spent )?at {PAYEE}{END}`),
  t('Monzo', 'transfer', true, String.raw`^you (?:sent|paid) {AMT} to {PAYEE}{END}`),
];

const MARKS: Record<string, string> = {
  S$: 'SGD', US$: 'USD', A$: 'AUD', AU$: 'AUD', C$: 'CAD', CA$: 'CAD', HK$: 'HKD',
  NZ$: 'NZD', NT$: 'TWD', RM: 'MYR', '£': 'GBP', '€': 'EUR',
};
const CODES = new Set('SGD USD GBP EUR AUD CAD NZD HKD TWD CNY JPY KRW MYR IDR THB PHP VND INR CHF SEK NOK DKK AED PLN CZK HUF TRY ZAR BRL MXN'.split(' '));
const NO_MINOR_UNITS = new Set(['JPY', 'KRW', 'VND', 'IDR', 'HUF']);

// Letters from other alphabets that look like Latin ones, in pairs.
const PAIRS = [...'аaвbсcԁdеeнhіiкkмmоoрpѕsтtуyхxøoαaεeιiκkνvοoρpτtᴏoᴛtᴘp'];
const LOOKALIKES = new Map(PAIRS.flatMap((ch, i) => (i % 2 ? [] : [[ch, PAIRS[i + 1]!] as const])));

const compile = (list: readonly string[]) => list.map((p) => new RegExp(p, 'u'));
const security = compile(SECURITY);
const squeezed = compile(SQUEEZED);
const notASpend = compile(NOT_A_SPEND);
const harmlessTail = HARMLESS_TAIL.map((p) => new RegExp(p, 'giu'));
const scrub = SCRUB.map((p) => new RegExp(p, 'gu'));
const templates = TEMPLATES.map((x) => ({
  ...x,
  regex: new RegExp(MACROS.reduce((p, [name, body]) => p.replaceAll(name, () => body), x.pattern), 'iu'),
}));

// Emoji that are really letters, such as a red square "P".
function badgeLetter(ch: string): string {
  const point = ch.codePointAt(0)!;
  const start = point >= 0x1f1e6 ? 0x1f1e6 : point >= 0x1f170 ? 0x1f170 : 0x1f150;
  return String.fromCharCode(65 + point - start);
}

/** Plain digits and spaces, no invisible characters, no emoji. Keeps case. */
export function normalise(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[\u{1F150}-\u{1F169}\u{1F170}-\u{1F189}\u{1F1E6}-\u{1F1FF}]/gu, badgeLetter)
    .replace(/[\p{Cf}\u{FE00}-\u{FE0F}]/gu, '')
    .replace(/[\u{2018}\u{2019}\u{2BC}`]/gu, "'")
    .replace(/[\u{2010}-\u{2015}\u{2212}]/gu, '-')
    .replace(/[\r\n\u{85}\u{2028}\u{2029}]+/gu, '\n')
    .replace(/[^\S\n]+|\p{So}+/gu, ' ')
    .replace(/ +/g, ' ')
    .replace(/ ?\n[ \n]*/g, '\n')
    .trim();
}

export function fold(text: string): string {
  const plain = text.normalize('NFKD').toLowerCase().replace(/\p{Mn}+/gu, '').replace(/\n/g, ' ');
  return [...plain].map((ch) => LOOKALIKES.get(ch) ?? ch).join('').normalize('NFC');
}

// Gate 1.
export function looksLikeSecurityMessage(raw: string): boolean {
  const folded = fold(normalise(raw));
  const letters = folded.replace(/[^a-z0-9]+/g, '');
  return security.some((r) => r.test(folded)) || squeezed.some((r) => r.test(letters));
}

export function readMoney(mark: string, digits: string, bank: Bank): { amount: string; currency: string } | null {
  const upper = mark.toUpperCase();
  // A bare "$" means US dollars only in Chase's own wording.
  const currency = MARKS[upper] ?? (CODES.has(upper) ? upper : upper === '$' && bank === 'Chase' ? 'USD' : null);
  if (!currency) return null;
  const [whole = '', cents] = digits.split('.');
  const grouped = /^[0-9]{1,3}(?:,[0-9]{3})+$/.test(whole);
  if (whole.includes(',') && !grouped) return null;
  // "SGD 482913" is more likely a code in the wrong place than a price.
  // Without cents, only short amounts and grouped yen-style amounts pass.
  if (cents === undefined && whole.length > 3 && !(grouped && NO_MINOR_UNITS.has(currency))) return null;
  const units = whole.replaceAll(',', '').replace(/^0+(?=[0-9])/, '');
  if (units.length > 9 || !/[1-9]/.test(digits)) return null;
  return { amount: cents === undefined ? units : `${units}.${cents}`, currency };
}

// Gate 3, for the payee.
export function scrubPayee(raw: string): string | null {
  const name = scrub
    .reduce((text, r) => text.replace(r, ' '), raw)
    .replace(/\([ ()]*\)/g, ' ')
    .replace(/ +/g, ' ')
    .replace(/^[ *#.,:;/_-]+|[ *#.,:;/_-]+$/g, '');
  return /\p{L}/u.test(name) ? name : null;
}

// Gate 3, for whatever follows the spend.
export function tailHoldsCode(tail: string): boolean {
  return scrub.some((r) => harmlessTail.reduce((text, h) => text.replace(h, ' '), tail).search(r) >= 0);
}

export const saysNotASpend = (text: string): boolean => notASpend.some((r) => r.test(fold(text)));

/**
 * Pass `bank` when you know which app sent the alert. Wording that does not
 * name its bank is only read when you do.
 */
export function parseBankAlert(raw: string, bank?: Bank): Result {
  const no = (reason: Rejection): Result => ({ ok: false, reason });
  if (raw.length > MAX_LENGTH) return no('unrecognised');
  if (looksLikeSecurityMessage(raw)) return no('security');
  const text = normalise(raw);
  if (saysNotASpend(text)) return no('not-a-spend');

  for (const template of templates) {
    if (bank ? bank !== template.bank : template.needsHint) continue;
    const match = template.regex.exec(text);
    const found = match?.groups;
    if (!found) continue;
    if (tailHoldsCode(text.slice(match.index + match[0].length))) return no('security');
    const money = readMoney(found['cur']!, found['num']!, template.bank);
    if (!money) return no('unclear-amount');
    return {
      ok: true,
      spend: { bank: template.bank, kind: template.kind, ...money, payee: scrubPayee(found['payee']!), cardLast4: found['card'] ?? null },
    };
  }
  return no('unrecognised');
}

// Turns a PayNow or PayLah! alert email into a spend, or throws it away.
// Needs parser.ts next to it. No other dependencies, no network, no logging.
//
// Same gates as parser.ts, plus what an email adds:
//   - Money coming in, scheduled payments and top-ups of your own wallet are
//     never spends.
//   - Each email must hold one completed payment. Forwarded mail, digests and
//     raw HTML are turned down.
//   - Bank emails carry footers and long references. The few we know are
//     listed below word for word. Anything else that looks like a code still
//     rejects the whole email.
//
// swift/Sources/BankAlertParser/PayNowEmailParser.swift is the same thing in
// Swift. The test suite fails if the two pattern lists drift apart.

import { MACROS, fold, looksLikeSecurityMessage, normalise, readMoney, saysNotASpend, scrubPayee, tailHoldsCode } from './parser.ts';
import type { Bank, Rejection, Spend } from './parser.ts';

export interface PayNowSpend extends Spend {
  kind: 'transfer';
  /** PayLah! transfers and Scan & Pay don't always travel over PayNow. */
  method: 'PayNow' | 'PayLah!';
  /** Singapore time, such as "2026-12-10T14:32+08:00". Null when the email doesn't settle it. */
  paidAt: string | null;
  /** The bank's own reference, for spotting duplicates. Don't save it: save `replayKey` instead. */
  reference: string | null;
}

export type PayNowResult = { ok: true; spend: PayNowSpend } | { ok: false; reason: Rejection };

export interface Email {
  subject: string;
  /** Plain text. */
  body: string;
  /** DBS emails leave out the year. Pass this to get a `paidAt` for them. */
  receivedAt?: Date;
}

const MAX_SUBJECT = 512;
const MAX_BODY = 8000;

// After `normalise`, \s is one space or one line break.

// Sentences that would trip the security gate in every genuine alert. Each is
// spelled out in full and holds no digits, so nothing can hide inside one:
// slip in a single extra word and it no longer matches.
export const KNOWN_SENTENCES: readonly string[] = [
  String.raw`we\sare\spleased\sto\sconfirm\sthat\sthe\stransaction\swas\scompleted`,
  String.raw`to\sview\stransaction\sdetails,\splease\slog\s?in\sto\sdigibank`,
  String.raw`to\sview\syour\stransactions,\slog\s?in\sto\syour\spaylah!\swallet\sand\sselect\s["“”']?history["“”']?\sat\sthe\sbottom\sbar\sof\sthe\shome\spage`,
];

// Matched against folded text, on top of NOT_A_SPEND in parser.ts.
export const NOT_SENT: readonly string[] = [
  String.raw`(?<![a-z])(?:scheduled|future-dated|pending|on hold|payment request|top[ -]?up)(?![a-z])`,
];

export const NOT_ONE_PAYMENT: readonly string[] = [
  String.raw`</?(?:!doctype|html|head|body|table|tr|td|div|span|p|br)(?![a-z])`,
  String.raw`^(?:fwd?|re)\s?:|forwarded message|original message|begin forwarded`,
];

// Counted. Two of these mean two payments, or one quoted inside another.
export const LEAD = String.raw`we\srefer\sto\s(?:your|an?)\s|the\sfollowing\spaynow\stransfer|you\smade\sa\spaynow\stransfer`;

// PayNow only moves Singapore dollars. Another currency means an overseas
// transfer, where it isn't clear which amount you paid.
export const FOREIGN = String.raw`(?<![a-z])(?:(?:us|au|ca|hk|nz|nt|a|c)\$|(?:usd|gbp|eur|aud|cad|nzd|hkd|twd|cny|jpy|krw|myr|idr|thb|php|vnd|inr|chf|rm)(?![a-z]))\s?[0-9]|[£€¥฿₹]\s?[0-9]`;

// The payee is you: a top-up, or a refund into your own wallet.
export const OWN = String.raw`^paylah!\s?wallet|(?:^|\s)(?:account|a/c)(?:\sending|$)`;

// Digits a bank prints around the payment. Never part of the output, apart from
// the reference, which is longer than any one-time code.
export const REFERENCE = String.raw`(?:transaction\sref|reference\snumber)\s?:\s?(?<ref>[a-z0-9]{12,40})(?![a-z0-9])`;
export const EXPLAINED: readonly string[] = [
  String.raw`(?:transaction\sref|reference\snumber)\s?:\s?[a-z0-9]{12,40}(?![a-z0-9])`,
  String.raw`from\syour\saccount\s?:\s?[^\n]{0,60}?\(-[0-9]{3,6}\)`,
  String.raw`(?<![a-z])description\s?:\s?[^\n]{0,80}?(?=\n|\sreference\snumber|$)`,
  String.raw`co\.\sreg\.\sno\.\s?:?\s?[0-9]{9}[a-z](?![a-z0-9])`,
  String.raw`(?:\(?\+65\)?[ -]?[0-9]{4}|1800[ -]?[0-9]{3})[ -]?[0-9]{4}(?![0-9])`,
  // A year, as in "April 2022".
  String.raw`(?<![0-9])20[23][0-9](?![0-9])`,
];

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

// Used with {AMT} and {PAYEE} from parser.ts.
export const EMAIL_MACROS: readonly (readonly [string, string])[] = [
  ['{DATE}', String.raw`(?<day>[0-9]{1,2})\s(?<month>jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}(?:\s(?<year>(?:20)?[0-9]{2})(?![0-9]|[:.][0-9]))?`],
  ['{CLOCK}', String.raw`(?<hour>[0-9]{1,2})[:.](?<minute>[0-9]{2})(?:\s?(?<half>[ap]m))?(?:\s?\(?sgt\)?)?`],
  // A name inside a sentence, which can wrap onto a second line.
  ['{NAME}', String.raw`(?<payee>[\s\S]{2,60}?)`],
  // How the bank found the payee: "(Mobile ending 1234)". Dropped.
  ['{ID}', String.raw`(?:\s?\((?:mobile|uen|nric|fin|nric/fin)(?:\sno\.?)?\s[^()\n]{1,30}\))?`],
];

export interface EmailTemplate {
  bank: Bank;
  pattern: string;
}

export const EMAIL_TEMPLATES: readonly EmailTemplate[] = [
  { bank: 'DBS', pattern: String.raw`we\srefer\sto\s(?:your|an?)\s(?<method>paynow|paylah!)(?:\sscan\s&\spay)?(?:\stransfer)?\sdated\s[0-9]{1,2}\s[a-z]{3,9}(?:\s20[0-9]{2})?\.\swe\sare\spleased\sto\sconfirm\sthat\sthe\stransaction\swas\scompleted\.?\sdate\s&\stime\s?:\s?{DATE},?\s?{CLOCK}\samount\s?:\s?{AMT}\sfrom\s?:\s?[^\n]{2,80}?\sto\s?:\s?{PAYEE}{ID}(?=\n|$|\.?\sif\sunauthorised|\sto\sview\s)` },
  { bank: 'UOB', pattern: String.raw`you\smade\sa\s(?<method>paynow)\stransfer\sof\s{AMT}\sto\s{NAME}{ID}(?:\son\syour\sa/c\sending\s[0-9]{3,6})?\sat\s{CLOCK},?\s{DATE}(?:,?\son\syour\sa/c\sending\s[0-9]{3,6})?` },
  { bank: 'OCBC', pattern: String.raw`the\sfollowing\s(?<method>paynow)\stransfer\shas\sbeen\smade\sto\s{NAME}{ID}(?:\susing\s(?:his/her|his|her|their)\s(?:mobile|nric|fin|uen|unique\sentity\snumber)[^\n]{0,40}?)?\.?\sdate\s?:\s?{DATE}\stime\s?:\s?{CLOCK}\samount\s?:\s?{AMT}` },
];

const macros = [...MACROS, ...EMAIL_MACROS];
const compile = (pattern: string, flags: string) => new RegExp(macros.reduce((p, [name, body]) => p.replaceAll(name, () => body), pattern), flags);
const knownSentences = KNOWN_SENTENCES.map((p) => compile(p, 'giu'));
const notSent = NOT_SENT.map((p) => compile(p, 'u'));
const notOnePayment = NOT_ONE_PAYMENT.map((p) => compile(p, 'iu'));
const explained = EXPLAINED.map((p) => compile(p, 'giu'));
const [lead, foreign, own, reference] = [compile(LEAD, 'giu'), compile(FOREIGN, 'iu'), compile(OWN, 'iu'), compile(REFERENCE, 'iu')];
const templates = EMAIL_TEMPLATES.map((x) => ({ ...x, regex: compile(x.pattern, 'iu') }));

const without = (list: readonly RegExp[], text: string) => list.reduce((left, r) => left.replace(r, ' '), text);

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;

// Singapore has no daylight saving, so its clock is always UTC+8.
function readTime(found: Record<string, string | undefined>, receivedAt?: Date): string | null {
  const [day, month, minute] = [Number(found['day']), MONTHS.indexOf(found['month']!.toLowerCase()), Number(found['minute'])];
  const half = found['half']?.toLowerCase();
  let hour = Number(found['hour']);
  // OCBC prints "17:20 PM", so an hour past twelve is left alone.
  if (half === 'pm' && hour < 12) hour += 12;
  else if (half === 'am' && hour === 12) hour = 0;
  else if (half === 'am' && hour > 12) return null;
  if (hour > 23 || minute > 59) return null;

  const received = receivedAt?.getTime();
  const printed = found['year'];
  if (received !== undefined && Number.isNaN(received)) return null;
  if (!printed && received === undefined) return null;
  const now = printed ? Number(printed) % 100 + 2000 : new Date(received! + 8 * 60 * MINUTE).getUTCFullYear();
  for (const year of printed ? [now] : [now, now - 1, now + 1]) {
    const local = new Date(Date.UTC(year, month, day, hour, minute));
    if (local.getUTCDate() !== day) continue; // 31 Nov
    const age = received === undefined ? 0 : received - (local.getTime() - 8 * 60 * MINUTE);
    // Five minutes of clock drift. A guessed year must also be a recent one.
    if (age < -5 * MINUTE || (!printed && age > 7 * DAY)) continue;
    return `${local.toISOString().slice(0, 16)}+08:00`;
  }
  return null;
}

export function parsePayNowEmail({ subject, body, receivedAt }: Email): PayNowResult {
  const no = (reason: Rejection): PayNowResult => ({ ok: false, reason });
  if (subject.length > MAX_SUBJECT || body.length > MAX_BODY) return no('unrecognised');
  // Some mail apps draw the table with bars.
  const text = normalise(body.replaceAll('|', ' '));
  const title = normalise(subject);
  if (looksLikeSecurityMessage(`${title}\n${without(knownSentences, text)}`)) return no('security');
  const all = `${title}\n${text}`;
  if (saysNotASpend(all) || notSent.some((r) => r.test(fold(all)))) return no('not-a-spend');
  if (notOnePayment.some((r) => r.test(all)) || [...text.matchAll(lead)].length !== 1) return no('unrecognised');

  for (const template of templates) {
    const match = template.regex.exec(text);
    const found = match?.groups;
    if (!found) continue;
    const around = `${text.slice(0, match.index)}\n${text.slice(match.index + match[0].length)}`;
    if (tailHoldsCode(without(explained, `${title}\n${around}`))) return no('security');
    const payee = found['payee']!.replaceAll('\n', ' ');
    if (own.test(payee)) return no('not-a-spend');
    const money = readMoney(found['cur']!, found['num']!, template.bank);
    // These banks always print the cents. "SGD 12" means the email was cut short.
    if (!money || !money.amount.includes('.') || money.currency !== 'SGD' || foreign.test(all)) return no('unclear-amount');
    const ref = reference.exec(around)?.groups?.['ref'];
    return {
      ok: true,
      spend: {
        bank: template.bank,
        kind: 'transfer',
        ...money,
        payee: scrubPayee(payee),
        cardLast4: null,
        method: found['method']!.toLowerCase() === 'paynow' ? 'PayNow' : 'PayLah!',
        paidAt: readTime(found, receivedAt),
        // "xxxxxxxx1111" is masked, so two payments could share it.
        reference: ref && !/x{4}/i.test(ref) ? ref : null,
      },
    };
  }
  return no('unrecognised');
}

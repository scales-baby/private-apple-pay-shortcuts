// Has this payment been logged already? Works across Apple Pay taps, bank
// alerts and PayNow emails. One file, no dependencies, no network.
//
// Only the bank's own reference proves that two messages are one payment. The
// same amount a minute apart might be two coffees, so that is only ever
// "possible": ask the person, and never drop it for them.
//
// swift/Sources/BankAlertParser/Duplicates.swift is the same thing in Swift.

export interface Logged {
  /** Decimal text, as the parsers return it. */
  amount: string;
  currency: string;
  /** When it was paid. If that isn't known, when the message arrived. */
  at: Date;
  /** From `replayKey`. Leave it out for taps and card alerts. */
  key?: string | null;
}

export type Match =
  | 'new'
  | 'same' // the same bank reference: safe to skip
  | 'possible'; // the same amount at about the same time: ask

export const WINDOW_SECONDS = 180;

/** "12", "12.5" and "12.50" are the same money. */
function plainAmount(amount: string): string {
  const [whole = '', cents = ''] = amount.split('.');
  return `${whole.replace(/^0+(?=[0-9])/, '')}.${cents.padEnd(2, '0')}`;
}

/**
 * A short, repeatable stand-in for the bank's reference, so you never have to
 * save the reference itself. Null when the email had none. This is a plain
 * fingerprint (64-bit FNV-1a), not encryption.
 */
export function replayKey(spend: { bank: string; amount: string; currency: string; reference: string | null }): string | null {
  if (!spend.reference) return null;
  // Lengths first, so no two sets of fields can run together into one text.
  const text = ['v1', spend.bank, spend.reference.toUpperCase(), spend.currency, plainAmount(spend.amount)].map((x) => `${x.length}:${x}`).join('');
  let hash = 0xcbf29ce484222325n;
  for (const ch of text) hash = BigInt.asUintN(64, (hash ^ BigInt(ch.codePointAt(0)!)) * 0x100000001b3n);
  return hash.toString(16).padStart(16, '0');
}

export function findDuplicate(next: Logged, logged: readonly Logged[], windowSeconds: number = WINDOW_SECONDS): Match {
  let match: Match = 'new';
  for (const old of logged) {
    // Two references settle it, either way.
    if (next.key && old.key) {
      if (next.key === old.key) return 'same';
      continue;
    }
    if (next.currency !== old.currency || plainAmount(next.amount) !== plainAmount(old.amount)) continue;
    // Written so that an unreadable date counts as possible.
    if (!(Math.abs(next.at.getTime() - old.at.getTime()) > windowSeconds * 1000)) match = 'possible';
  }
  return match;
}

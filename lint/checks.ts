/**
 * Checks for the repo's own files. No packages, no network.
 * Each check takes text and returns a list of problems, so the tests can plant a fault and see it caught.
 * Banned words are written in pieces so this file can be scanned like any other.
 */

export type Files = ReadonlyMap<string, string>;

const lineOf = (text: string, index: number) => text.slice(0, index).split('\n').length;

/** Long dashes, typed or written as HTML. */
export function longDashes(text: string): string[] {
  return [...text.matchAll(/\u2014|&(?:mdash|#8212|#x2014);/gi)].map((m) => `line ${lineOf(text, m.index)}: long dash`);
}

const OFF_TOPIC = [
  ['cryp', 'to'], ['bit', 'coin'], ['eth', 'ereum'], ['sol', 'ana'], ['block', 'chain'], ['web', '3'],
  ['stable', 'coin'], ['de', 'fi'], ['n', 'ft'], ['b', 'tc'], ['us', 'dc'], ['us', 'dt'], ['alt', 'coin'], ['meme', 'coin'],
  ['air', 'drop token'], ['seed ', 'phrase'], ['on', '-chain'],
].map((parts) => parts.join(''));
const LONG = OFF_TOPIC.filter((word) => word.length > 5);
const SHORT = OFF_TOPIC.filter((word) => word.length <= 5);
const offTopic = new RegExp(`(?<![a-z])(?:${LONG.join('|')})(?!gra|kit)|(?<![a-z])(?:${SHORT.join('|')})s?(?![a-z])`, 'gi');

/** This project is about cards and budgets only. Security terms such as "cryptogram" are fine. */
export function offTopicWords(text: string): string[] {
  return [...text.matchAll(offTopic)].map((m) => `line ${lineOf(text, m.index)}: off-topic word "${m[0]}"`);
}

const SECRETS: [string, RegExp][] = [
  ['private key', /-{5}BEGIN [A-Z ]*PRIVATE KEY/g],
  ['GitHub token', /(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/g],
  ['AWS key', /(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])/g],
  ['Google key', /AIza[A-Za-z0-9_-]{35}/g],
  ['Slack token', /xox[abeoprs]-[A-Za-z0-9-]{10,}/g],
  ['API key', /(?<![A-Za-z0-9])[sr]k[-_](?:live|test|proj|ant)[-_][A-Za-z0-9_-]{16,}/g],
  ['GitLab token', /glpat-[A-Za-z0-9_-]{20,}/g],
  ['bearer token', /bearer\s+(?=[A-Za-z0-9._~+/-]*\d)[A-Za-z0-9._~+/-]{20,}/gi],
  ['npm token', /npm_[A-Za-z0-9]{36}/g],
  ['signed token', /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  ['login in a link', /https?:\/\/[^\s/:@]+:[^\s/@]+@/g],
  ['assigned secret', /(?:api[_-]?key|client[_-]?secret|access[_-]?token|password)["']?\s*[:=]\s*["']?(?=[A-Za-z0-9+/_=-]*\d)[A-Za-z0-9+/_=-]{16,}/gi],
];

/** Reports the kind and the line, never the value, so a CI log can't leak it again. */
export function secrets(text: string): string[] {
  return SECRETS.flatMap(([kind, regex]) => [...text.matchAll(regex)].map((m) => `line ${lineOf(text, m.index)}: ${kind}`));
}

/** Email addresses and full card numbers have no place here. */
export function personalData(text: string): string[] {
  const emails = [...text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g)];
  const cards = [...text.matchAll(/(?<!\d|\d\.)\d(?:[ -]?\d){12,18}(?!\d|\.\d)/g)].filter((m) => luhn(m[0].replace(/\D/g, '')));
  return [
    ...emails.map((m) => `line ${lineOf(text, m.index)}: email address`),
    ...cards.map((m) => `line ${lineOf(text, m.index)}: card number`),
  ];
}

function luhn(digits: string): boolean {
  const sum = [...digits].reverse().reduce((total, d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1);
    return total + (n > 9 ? n - 9 : n);
  }, 0);
  return sum % 10 === 0;
}

export function json(text: string): string[] {
  try {
    JSON.parse(text);
    return [];
  } catch {
    return ['not valid JSON'];
  }
}

/** Blanks out fenced code but keeps the line count. `open` is the line of a block that never closes. */
function fences(text: string): { prose: string; open: number } {
  let fence = '';
  let open = 0;
  const prose = text.split('\n').map((line, i) => {
    const [, mark = '', info = ''] = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/) ?? [];
    if (fence) {
      if (mark.startsWith(fence) && !info.trim()) [fence, open] = ['', 0];
      return '';
    }
    if (!mark || (mark[0] === '`' && info.includes('`'))) return line;
    [fence, open] = [mark, i + 1];
    return '';
  }).join('\n');
  return { prose, open };
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').replace(/`[^`]*`/g, 'code').split(/(?<!\\)\|/).length;

/** One title, headings in order, closed code blocks, and tables whose rows match their header. */
export function markdown(text: string): string[] {
  const problems: string[] = [];
  const { prose, open } = fences(text);
  if (open) problems.push(`line ${open}: code block never closes`);

  const lines = prose.split('\n');
  const front = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  const isTemplate = front > 0;
  if (lines[0] === '---' && !isTemplate) problems.push('line 1: front matter never closes');

  let level = 0;
  let titles = 0;
  for (const [i, line] of lines.entries()) {
    if (i <= front) continue;
    const heading = line.match(/^(#{1,6})(\s+\S.*)?$/);
    if (heading) {
      const depth = (heading[1] ?? '').length;
      if (!heading[2]) problems.push(`line ${i + 1}: empty heading`);
      if (depth === 1) titles++;
      if (level && depth > level + 1) problems.push(`line ${i + 1}: heading skips a level`);
      level = depth;
    }
    const isRow = (row: number) => row >= 0 && (lines[row] ?? '').trim().startsWith('|');
    if (!isRow(i) || isRow(i - 1)) continue;
    if (!/^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(lines[i + 1] ?? '')) problems.push(`line ${i + 1}: table has no line of dashes under its header`);
    for (let row = i; isRow(row); row++) {
      if (cells(lines[row] ?? '') !== cells(line)) problems.push(`line ${row + 1}: table row has a different number of columns`);
    }
  }
  if (!isTemplate && titles !== 1) problems.push(`needs exactly one title, found ${titles}`);
  return problems;
}

/** Issue templates need the fields GitHub shows in its picker. */
export function issueTemplate(text: string): string[] {
  const front = text.match(/^---\n([\s\S]*?)\n---\n/)?.[1];
  if (front === undefined) return ['no front matter'];
  return ['name', 'about'].filter((key) => !new RegExp(`^${key}: *\\S`, 'm').test(front)).map((key) => `front matter has no ${key}`);
}

/** The anchors GitHub gives a page: one for each heading, any set by hand, and #top. */
export function anchors(text: string): Set<string> {
  const { prose } = fences(text);
  const seen = new Map<string, number>();
  const found = new Set(['top', ...[...prose.matchAll(/<\w+\s[^>]*?(?:id|name)=["']([^"']+)["']/g)].map((m) => m[1] ?? '')]);
  for (const [, title = ''] of prose.matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
    const plain = title.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(?<!\w)_(.+?)_(?!\w)/g, '$1').toLowerCase();
    const slug = plain.replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '').replaceAll(' ', '-');
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    found.add(count ? `${slug}-${count}` : slug);
  }
  return found;
}

export type Link = { line: number; target: string };

const TITLE = String.raw`(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?`;
const INLINE = new RegExp(String.raw`\]\(\s*(?:<([^>\n]*)>|((?:[^()\s<]|\([^()\s]*\))*))${TITLE}\s*\)`, 'g');

export function links(text: string): Link[] {
  const body = fences(text).prose.replace(/`[^`\n]*`/g, (code) => ' '.repeat(code.length));
  const defined = new Map([...body.matchAll(/^ {0,3}\[([^\]]+)\]:\s*<?([^\s>]+)>?/gm)].map((m) => [(m[1] ?? '').toLowerCase(), m]));
  const found = [
    ...[...body.matchAll(INLINE)].map((m) => ({ index: m.index, target: m[1] ?? m[2] ?? '' })),
    ...[...defined.values()].map((m) => ({ index: m.index, target: m[2] ?? '' })),
    ...[...body.matchAll(/\s(?:href|src)=["']([^"']*)["']/gi)].map((m) => ({ index: m.index, target: m[1] ?? '' })),
    // Web addresses typed into the text, which GitHub turns into links.
    ...[...body.matchAll(/(?<![("'\]:<=] ?)(?<=^|[\s<(*])https?:\/\/[^\s<>)|]+/gm)].map((m) => ({ index: m.index, target: m[0].replace(/[.,;:!?*]+$/, '') })),
    ...[...body.matchAll(/<(https?:\/\/[^\s>]+)>/g)].map((m) => ({ index: m.index, target: m[1] ?? '' })),
    // [text][name] with no matching definition.
    ...[...body.matchAll(/\[([^\]\n]+)\]\[([^\]\n]*)\]/g)].filter((m) => !defined.has((m[2] || m[1] || '').toLowerCase())).map((m) => ({ index: m.index, target: '' })),
  ];
  return found.map(({ index, target }) => ({ line: lineOf(body, index), target }));
}

/** Drops a login from an address before it is printed. */
export const printable = (url: string) => url.replace(/\/\/[^/\s@]*@/, '//');

/** Follows every link inside the repo, including the part after #. */
export function localLinks(path: string, files: Files): string[] {
  const problems: string[] = [];
  for (const { line, target } of links(files.get(path) ?? '')) {
    if (/^https:\/\//.test(target)) continue;
    const at = `line ${line}: ${printable(target) || '(empty or undefined link)'}`;
    if (!target || /^[a-z][a-z0-9+.-]*:|^\//i.test(target)) {
      problems.push(`${at} must be https or a path in this repo`);
      continue;
    }
    const [file = '', anchor] = target.split('#');
    const full = file ? decodeURIComponent(new URL(file, `https://repo.invalid/${path}`).pathname).slice(1).replace(/\/$/, '') : path;
    const isFolder = [...files.keys()].some((name) => name.startsWith(`${full}/`));
    if (!files.has(full) && !isFolder) problems.push(`${at} does not exist`);
    else if (anchor !== undefined && !(/^L\d+(?:-L\d+)?$/.test(anchor) && !full.endsWith('.md')) && !anchors(files.get(full) ?? '').has(anchor)) problems.push(`${at} has no such heading`);
  }
  return problems;
}

/** Links that need the network to check, without the part after #. */
export function webLinks(text: string): string[] {
  return links(text).map((link) => link.target).filter((target) => target.startsWith('https://')).map((target) => target.replace(/#.*$/, ''));
}

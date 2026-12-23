/**
 * Opens every web link in the docs. Run with: npm run links
 * A missing page fails. A site that blocks robots or times out is only listed,
 * except hoard.scales.baby, which has to answer.
 */
import { printable, webLinks } from './checks.ts';
import { repoFiles } from './files.ts';

const OURS = 'hoard.scales.baby';
const pages = new Map<string, string[]>();
for (const [name, text] of repoFiles()) {
  if (!name.endsWith('.md')) continue;
  for (const url of webLinks(text)) pages.set(url, [...(pages.get(url) ?? []), name]);
}

async function open(url: string): Promise<{ status: number; note: string }> {
  let note = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((done) => setTimeout(done, attempt * 2000));
    try {
      const reply = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; link-check)', accept: 'text/html,*/*' } });
      await reply.body?.cancel();
      if (reply.status < 500 && reply.status !== 429) return { status: reply.status, note: '' };
      note = `status ${reply.status}`;
    } catch (error) {
      const cause = error instanceof Error && error.cause instanceof Error && 'code' in error.cause ? String(error.cause.code) : '';
      note = cause || (error instanceof Error ? error.name : 'failed');
      if (cause === 'ENOTFOUND' && attempt === 2) return { status: 404, note: 'no such site' };
    }
  }
  return { status: 0, note };
}

const results = await Promise.all([...pages].map(async ([url, names]) => ({ url, names, ...(await open(url)) })));
let broken = 0;
let unsure = 0;
for (const { url, names, status, note } of results) {
  const ok = status >= 200 && status < 300;
  const fails = !ok && (status === 404 || status === 410 || new URL(url).hostname === OURS);
  if (fails) broken++;
  else if (!ok) unsure++;
  console.log(`${ok ? 'ok     ' : fails ? 'BROKEN ' : 'unsure '} ${status || '---'} ${printable(url)}${note ? ` (${note})` : ''}${ok ? '' : ` in ${[...new Set(names)].join(', ')}`}`);
}
console.log(`\n${results.length} links: ${results.length - broken - unsure} ok, ${unsure} unsure, ${broken} broken`);
if (!results.length || broken) process.exitCode = 1;

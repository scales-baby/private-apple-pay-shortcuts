import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const SKIP = new Set(['.git', '.build', '.swiftpm', 'node_modules', '.DS_Store']);

/** Every file that is committed or about to be. Ignored files are left out. */
export function repoFiles(): Map<string, string> {
  const names = existsSync(join(root, '.git')) ? fromGit() : walk(root);
  return new Map(names.filter((name) => existsSync(join(root, name))).map((name) => [name, readFileSync(join(root, name), 'utf8')]));
}

function fromGit(): string[] {
  const list = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' });
  return [...new Set(list.split('\0').filter(Boolean))].sort();
}

/** For a downloaded ZIP, which has no git data. */
function walk(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).filter((entry) => !SKIP.has(entry.name) && !entry.name.endsWith('.csv')).flatMap((entry) => {
    const full = join(folder, entry.name);
    return entry.isDirectory() ? walk(full) : [relative(root, full).split(sep).join('/')];
  }).sort();
}

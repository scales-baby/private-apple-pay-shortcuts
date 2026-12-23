import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anchors, issueTemplate, json, links, localLinks, longDashes, markdown, offTopicWords, personalData, secrets, webLinks } from './checks.ts';
import { repoFiles } from './files.ts';

const files = repoFiles();
const read = (name: string) => files.get(name) ?? assert.fail(`${name} is missing`);
const named = (end: string) => [...files.keys()].filter((name) => name.endsWith(end));

// Every file in the repo, this one included. There is no exemption list.
for (const [name, text] of files) {
  test(`clean file: ${name}`, () => {
    assert.ok(!text.includes(String.fromCharCode(0xfffd)), 'text files only: screenshots and other binary files can hide personal details');
    assert.deepEqual([...longDashes(text), ...offTopicWords(text), ...secrets(text), ...personalData(text)], []);
    assert.ok(text.endsWith('\n'), 'needs a newline at the end');
  });
}

for (const name of named('.json')) {
  test(`valid JSON: ${name}`, () => assert.deepEqual(json(read(name)), []));
}

for (const name of named('.md')) {
  test(`well-formed page: ${name}`, () => assert.deepEqual(markdown(read(name)), []));
  test(`links inside the repo work: ${name}`, () => assert.deepEqual(localLinks(name, files), []));
}

for (const name of named('.md').filter((x) => x.startsWith('.github/ISSUE_TEMPLATE/'))) {
  test(`issue template: ${name}`, () => assert.deepEqual(issueTemplate(read(name)), []));
}

test('the checks found the files they are meant to read', () => {
  for (const name of ['README.md', 'CHANGELOG.md', 'guides/singapore-and-global-banks.md', 'docs/singapore-paynow-setup.md', 'vectors/spends.json', 'vectors/paynow-spends.json', '.github/workflows/test.yml', 'lint/repo.test.ts']) read(name);
});

const vectorShapes: Record<string, Record<string, (value: unknown) => boolean>> = {
  'vectors/spends.json': {
    basis: (x) => ['public-parser', 'illustrative', 'contributor-seen'].includes(String(x)),
    expect: (x) => typeof x === 'object' && x !== null,
  },
  'vectors/otp-rejection.json': { code: isText },
  'vectors/not-a-spend.json': { reason: isText },
  'vectors/paynow-spends.json': {
    subject: isText,
    basis: (x) => ['public-parser', 'illustrative', 'contributor-seen'].includes(String(x)),
    expect: (x) => typeof x === 'object' && x !== null,
  },
  'vectors/paynow-ignored.json': { subject: isText, reason: isText },
};

function isText(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

for (const name of named('.json').filter((x) => x.startsWith('vectors/'))) {
  test(`test messages have the right shape: ${name}`, () => {
    const shape = vectorShapes[name] ?? assert.fail(`add a shape for ${name}`);
    const rows: Record<string, unknown>[] = JSON.parse(read(name));
    assert.ok(Array.isArray(rows) && rows.length > 0);
    assert.equal(new Set(rows.map((row) => row['id'])).size, rows.length, 'ids must be unique');
    for (const row of rows) {
      assert.match(String(row['id']), /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      // One vector is an empty message on purpose.
      assert.ok(isText(row['text']) || row['id'] === 'empty', String(row['id']));
      for (const [key, valid] of Object.entries(shape)) assert.ok(valid(row[key]), `${row['id']}: ${key}`);
    }
  });
}

test('the version matches the newest changelog entry', () => {
  const { version } = JSON.parse(read('package.json'));
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.equal(read('CHANGELOG.md').match(/^## (\S+)/m)?.[1], version);
});

test('every doc, guide and recipe can be reached from the README', () => {
  const linked = new Set(links(read('README.md')).map((link) => link.target.split('#')[0]));
  for (const name of named('.md').filter((x) => /^(?:docs|guides|recipes)\//.test(x))) assert.ok(linked.has(name), name);
});

test('every page that sends people to Hoard says who makes it', () => {
  for (const name of named('.md').filter((x) => x !== 'CHANGELOG.md')) {
    if (webLinks(read(name)).some((url) => new URL(url).hostname === 'hoard.scales.baby')) assert.match(read(name), /same (?:maker|person|people|team)|maker of Hoard|we (?:also )?make Hoard/i, name);
  }
});

test('Shortcuts patterns shown on more than one page are identical', () => {
  const seen = new Map<string, string>();
  for (const name of named('.md')) {
    for (const [, title = '', body = ''] of read(name).matchAll(/<!-- pattern: (.+?) -->\n```text\n(.*)\n```/g)) {
      assert.equal(body, seen.get(title) ?? body, `${title} in ${name}`);
      seen.set(title, body);
    }
    const markers = read(name).match(/<!-- pattern:/g)?.length ?? 0;
    assert.equal(read(name).match(/<!-- pattern: .+? -->\n```text\n.+\n```/g)?.length ?? 0, markers, `${name}: a pattern marker has no block under it`);
  }
  assert.ok(seen.has('clean'));
});

// Plant each fault and see it caught. Faults are built from pieces so this file stays clean.
const dash = String.fromCharCode(0x2014);
const planted: [string, (text: string) => string[], string[], string[]][] = [
  ['long dashes', longDashes, [`a ${dash} b`, `a &${'mdash'}; b`, `a &#${'8212'}; b`], ['a - b', '2 to 3', 'S$1–2']],
  ['off-topic words', offTopicWords, [`${'Cryp'}to`, `${'bit'}coins`, `${'US'}DC`, `an ${'N'}FT`, `${'de'}fi`, `${'Web'}3`, `${'cryp'}tocurrency`], ['a payment cryptogram', 'CryptoKit', 'a non-chain cafe', 'Apple Wallet', 'define', 'definitely', 'a gift', 'description']],
  ['secrets', secrets, [
    `-----${'BEGIN'} PRIVATE KEY-----`, `${'gh'}p_${'a1'.repeat(18)}`, `${'AK'}IA${'Q7'.repeat(8)}`, `${'AI'}za${'x'.repeat(35)}`,
    `${'sk'}-ant-${'k9'.repeat(12)}`, `${'xo'}xb-${'1234567890'}`, `${'https'}://user:pass${'@'}example.com`, `${'api'}_key = "${'z8'.repeat(10)}"`, `${'api'}_key: ${'z8'.repeat(10)}`, `Bearer ${'t5'.repeat(15)}`, `${'gl'}pat-${'v3'.repeat(12)}`,
  ], ['Never share your password', 'https://example.com/a:b', 'the key is under the mat', 'skip-this-one', 'api_key: ${{ secrets.NAME }}']],
  ['personal data', personalData, [`someone${'@'}example.com`, `4111 1111${' 1111'} 1111`, `at 4111${'1111'.repeat(3)}. If`, `No.4111${'1111'.repeat(3)}`], ['call 1800 111 1111', 'S$4.20', 'ending 1234', '4111 1111 1111 1112']],
  ['JSON', json, ['{"a": 1,}', '', "{'a': 1}"], ['{"a": 1}', '[]']],
  ['pages', markdown, [
    'no title\n', '# A\n\n# B\n', '# A\n\n### C\n', '# A\n\n```text\nopen\n', '# A\n\n| a | b |\n|---|---|\n| 1 |\n', '# A\n\n##\n', '# A\n\n| a | b |\n| 1 | 2 |\n', '# A\n\n| a | b |\n|--|--|\n| 1 |\n', '---\nname: x\n',
  ], ['# A\n\n## B\n\n| a | b |\n|---|---|\n| `x|y` | 2 |\n', '# A\n\n```text\n# not a title\n```\n', '# A\n\n```md\n```sh\nx\n```\n', '---\nname: x\nabout: y\n---\n\ntext\n']],
  ['issue templates', issueTemplate, ['no front matter', '---\nname: x\n---\n', '---\nname:\nabout: y\n---\n'], ['---\nname: x\nabout: y\n---\n']],
];

for (const [what, check, bad, good] of planted) {
  test(`the check for ${what} catches planted faults and passes clean text`, () => {
    for (const text of bad) assert.notDeepEqual(check(text), [], `missed fault ${bad.indexOf(text) + 1}`);
    for (const text of good) assert.deepEqual(check(text), [], text);
  });
}

test('the link check catches planted faults', () => {
  const page = (text: string) => new Map([['a/page.md', `# Page\n\n## It's here\n\n${text}\n`], ['b.md', '# B\n\n## One\n\n## One\n'], ['c.ts', '']]);
  for (const bad of ['[x](missing.md)', '[x](#nowhere)', '[x](../b.md#two)', '[x](http://example.com)', '[x]()', '[x](/b.md)', '[x](javascript:void)', '[x]: missing.md', '<a href="missing.md">x</a>', '| a | [x](missing.md) |', "[x](missing.md 'title')", '[x](<no page.md>)', '[x][nope]', 'see http://example.com']) {
    assert.notDeepEqual(localLinks('a/page.md', page(bad)), [], bad);
  }
  for (const good of ['[x](../b.md)', '[x](#its-here)', '[x](../b.md#one-1)', '[x](https://example.com)', '`[x](missing.md)`', '```\n[x](missing.md)\n```', '[x](../a)', '[x](#top)', '[x](../c.ts#L10)', '<a id="mine"></a>[x](#mine)', '[x][ok]\n\n[ok]: ../b.md']) {
    assert.deepEqual(localLinks('a/page.md', page(good)), [], good);
  }
  assert.deepEqual(webLinks('[a](https://example.com/x#y) and [b](c.md)'), ['https://example.com/x']);
  assert.deepEqual(webLinks('See https://example.com/y. [x](https://example.com/a_(b))'), ['https://example.com/a_(b)', 'https://example.com/y']);
  const shown = localLinks('p.md', new Map([['p.md', `[x](${'http'}://user:hunter2${'@'}example.com)`]]));
  assert.ok(shown.length === 1 && !shown[0]?.includes('hunter2'));
  assert.ok(anchors('# For developers').has('for-developers'));
});

test('a leaked secret is reported without printing it', () => {
  const value = `${'gh'}p_${'b2'.repeat(18)}`;
  assert.deepEqual(secrets(`first\n${value}`), ['line 2: GitHub token']);
});

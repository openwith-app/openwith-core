import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { extensionPlist, join } from '../scripts/rulebook.ts';
import { type Expand, expandPattern } from './expand-pattern.ts';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

test('rulebook.json is the join of rulebook/<domain>/ (run npm run rulebook)', () => {
  assert.deepEqual(read('../rulebook.json'), join());
});

test('every domain folder is listed once in rulebook/index.json, and every app file once in its domain.json', () => {
  const dirs = (p: string) => readdirSync(new URL(p, import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory());
  const domains = dirs('../rulebook/').map((d) => d.name);
  assert.deepEqual([...read('../rulebook/index.json').domains].sort(), domains.sort());
  for (const domain of domains) {
    const files = readdirSync(new URL(`../rulebook/${domain}/apps/`, import.meta.url)).map((f) => f.replace(/\.json$/, ''));
    assert.deepEqual([...read(`../rulebook/${domain}/domain.json`).apps].sort(), files.sort(), domain);
  }
});

test('published rule ids are never renamed or removed: wrappers store them as defaults', () => {
  const rb = join();
  const ids = new Set([...rb.expand, ...rb.sources, ...rb.targets].map((r) => r.id));
  for (const id of read('../rulebook/published-ids.json')) assert.ok(ids.has(id), `"${id}" was published; keep it`);
});

test("the share extension's Info.plist lists every expand pattern, for warming at capture (run npm run rulebook)", () => {
  const plist = readFileSync(new URL('../expo/targets/share/Info.plist', import.meta.url), 'utf8');
  assert.equal(plist, extensionPlist((join().expand as unknown as Expand[]).map(expandPattern)));
  assert.ok(plist.includes('<string>^https?://maps\\.apple/p/(?:[\\w.~-]+)</string>'));
});

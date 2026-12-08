import assert from 'node:assert/strict';
import { test } from 'node:test';
import { files } from './hand-off.ts';
import { compile, expandPattern, opensAsIs, render, route, rulebook, scheme, targetsFor } from './rulebook.ts';

const fields = (kind: string) => {
  const k = rulebook.kinds[kind];
  assert.ok(k, `unknown kind "${kind}"`);
  return [...k.required, ...(k.optional ?? [])];
};
const placeholders = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
const sourceRes = rulebook.sources.map((s) => [s.id, compile(s.pattern)] as const);
const expandRes = rulebook.expand.map((e) => [e.id, compile(expandPattern(e))] as const);
const matching = (url: string) => [...sourceRes, ...expandRes].filter(([, re]) => re.test(url)).map(([id]) => id);

test('ids are unique', () => {
  for (const list of [rulebook.sources, rulebook.targets, rulebook.expand]) {
    const ids = list.map((x) => x.id);
    assert.deepEqual(ids, [...new Set(ids)]);
  }
});

test('expand entries name literal prefixes; the built pattern can match no other host (ADR 0014)', () => {
  for (const e of rulebook.expand)
    for (const p of e.prefixes) assert.match(p, /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[\w.~-]+)*$/i, `${e.id}: "${p}"`);
  const pattern = (path: string) => expandPattern({ id: 'x', prefixes: ['maps.apple/p'], path, examples: [] });
  // A path that could escape its group (a top-level | or an unbalanced parenthesis) is refused.
  assert.throws(() => pattern('x)|(.*'), /path/);
  assert.throws(() => pattern('[x'), /path/);
  const re = compile(pattern('[\\w-]+|.*tracker'));
  assert.ok(!re.test('https://x.tracker.example/log'), 'a | in the path stays inside it');
  assert.throws(() => expandPattern({ id: 'x', prefixes: ['[^/]*.example'], path: 'x', examples: [] }), /prefix/);
});

test('built expand patterns behave as the hand-written ones they replaced', () => {
  const before: Record<string, string> = {
    'apple-maps-short': '^https?://maps\\.apple/p/[\\w.~-]+',
    'google-maps-short': '^https?://(?:maps\\.app\\.goo\\.gl|goo\\.gl/maps)/[\\w-]+',
  };
  assert.deepEqual(rulebook.expand.map((e) => e.id).sort(), Object.keys(before).sort());
  const probes = [
    ...rulebook.expand.flatMap((e) => e.examples),
    'https://maps.apple/p/',
    'https://maps.apple.evil.com/p/x',
    'https://evil.com/maps.apple/p/x',
    'http://MAPS.APPLE/p/x',
    'https://maps.app.goo.gl/',
    'https://goo.gl/maps',
    'https://goo.gl/x',
    'https://goo.gl/maps/a b',
    'https://maps.app.goo.gl.evil/x',
    'https://user@maps.apple/p/x',
    'https://maps.apple:443/p/x',
    ' https://goo.gl/maps/x',
  ];
  for (const e of rulebook.expand)
    for (const url of probes) assert.equal(compile(expandPattern(e)).test(url), compile(before[e.id]).test(url), `${e.id}: ${url}`);
});

test('patterns stay portable to Hermes and Safari', () => {
  for (const { id, pattern } of [...rulebook.sources, ...rulebook.expand.map((e) => ({ id: e.id, pattern: expandPattern(e) }))]) {
    assert.ok(!/\(\?<[=!]/.test(pattern), `${id}: no lookbehind`);
    assert.ok(!/\\[pP]\{/.test(pattern), `${id}: no \\p{}`);
    const names = [...pattern.matchAll(/\(\?<(\w+)>/g)].map((m) => m[1]);
    assert.deepEqual(names, [...new Set(names)], `${id}: no duplicate group names`);
  }
});

test('sources capture only their kind’s fields, and every required one', () => {
  for (const s of rulebook.sources) {
    const groups = [...s.pattern.matchAll(/\(\?<(\w+)>/g)].map((m) => m[1]);
    for (const g of groups) assert.ok(fields(s.kind).includes(g), `${s.id}: "${g}" is not a ${s.kind} field`);
    for (const r of rulebook.kinds[s.kind].required) assert.ok(groups.includes(r), `${s.id}: missing required "${r}"`);
  }
});

test('every example matches only its own rule and yields its payload', () => {
  for (const s of rulebook.sources)
    for (const ex of s.examples) {
      assert.deepEqual(matching(ex.input), [s.id], ex.input);
      assert.deepEqual(route(ex.input)?.payload, ex.expect, ex.input);
    }
  for (const e of rulebook.expand) for (const input of e.examples) assert.deepEqual(matching(input), [e.id], input);
});

test('look-alike hosts match no rule: a host ends where the real one does', () => {
  for (const url of [
    'https://google.evil.com/maps/place/X/@1,2',
    'https://www.google.com.evil.net/maps/@1,2,15z',
    'https://maps.google.example/?q=1,2',
    'https://maps.google.co.uk.evil.io/?q=Odeon',
    'https://maps.apple.com.evil.io/?ll=1,2',
  ])
    assert.deepEqual(matching(url), [], url);
  for (const url of ['https://www.google.de/maps/@1,2,15z', 'https://www.google.co.uk/maps/@1,2,15z', 'https://maps.google.com.br/?q=1,2'])
    assert.equal(matching(url).length, 1, url);
});

test('targets use only their kind’s fields and render valid URLs for every example', () => {
  for (const t of rulebook.targets) {
    for (const tpl of [t.app, t.web].filter((x) => x !== undefined))
      for (const p of placeholders(tpl)) assert.ok(fields(t.kind).includes(p), `${t.id}: "${p}" is not a ${t.kind} field`);
    if (t.web) assert.match(t.web, /^https:\/\//, `${t.id}: web must be https`);
    for (const s of rulebook.sources.filter((s) => s.kind === t.kind))
      for (const ex of s.examples)
        for (const tpl of [t.app, t.web].filter((x) => x !== undefined))
          assert.doesNotThrow(() => new URL(render(tpl, ex.expect)), `${t.id} × ${ex.input}`);
  }
});

test('app schemes fit the 25-entry LSApplicationQueriesSchemes cap (ADR 0007)', () => {
  const schemes = new Set(rulebook.targets.map(scheme).filter(Boolean));
  assert.ok(schemes.size <= 25, `${schemes.size} schemes`);
});

test('unknown links route to nothing', () => {
  assert.equal(route('https://example.com/maps/@1,2'), null);
  assert.equal(route('https://www.google.com/maps/search/?api=1&query=coffee'), null);
});

test('a link that repeats a query key routes to nothing: one link must not mean two places', () => {
  for (const url of [
    'https://maps.apple.com/?ll=48.8584,2.2945&q=A&ll=-33.8568,151.2153',
    'https://maps.google.com/?q=1,2&q=3,4',
    'https://maps.google.com/?q=Eiffel&q=1,2',
  ])
    assert.equal(route(url), null, url);
});

test('coordinates outside the globe route to nothing', () => {
  for (const ll of ['999,-999', '90.1,0', '0,-180.5']) assert.equal(route(`https://maps.apple.com/?ll=${ll}`), null, ll);
  assert.deepEqual(route('https://maps.apple.com/?ll=-90,180')?.payload, { lat: '-90', lng: '180' });
});

test('render encodes values and blanks absent optional fields', () => {
  const app = targetsFor('place').find((t) => t.id === 'organic-maps')?.app ?? '';
  assert.equal(render(app, { lat: '1', lng: '2', name: 'A&B' }), 'om://map?v=1&ll=1,2&n=A%26B');
  assert.equal(render(app, { lat: '1', lng: '2' }), 'om://map?v=1&ll=1,2&n=');
});

test('an expanded Google short link (name and address, no coordinates) routes to a place search', () => {
  const r = route('https://maps.google.com?q=Ferry+Building,+1+Ferry+Building,+San+Francisco,+CA+94111&ftid=0x808f:0x3c4d&entry=gps');
  assert.equal(r?.source.kind, 'place-search');
  assert.deepEqual(r?.payload, { query: 'Ferry Building, 1 Ferry Building, San Francisco, CA 94111' });
  assert.deepEqual(
    targetsFor('place-search').map((t) => t.id),
    ['apple-maps-search', 'google-maps-search', 'organic-maps-search', 'waze-search'],
  );
});

test('Waze shows the place; it never starts directions', () => {
  for (const t of rulebook.targets) for (const tpl of [t.app, t.web]) assert.ok(!tpl?.includes('navigate=yes'), t.id);
});

test('file targets name a built-in serializer that accepts their kind, and have no URLs (ADR 0012)', () => {
  const fileTargets = rulebook.targets.filter((t) => t.file);
  assert.deepEqual(
    fileTargets.map((t) => t.id),
    ['gpx'],
  );
  for (const t of fileTargets) {
    const serializer = t.file && files[t.file];
    assert.ok(serializer, `${t.id}: no serializer "${t.file}"`);
    assert.ok(serializer.kinds.includes(t.kind), `${t.id}: ${t.file} can't write ${t.kind}`);
    assert.ok(!t.app && !t.web, `${t.id}: a file target has no app or web link`);
  }
});

test('a short link may name the target that opens it as-is, skipping Expand', () => {
  for (const e of rulebook.expand)
    if (e.opensIn)
      assert.ok(
        rulebook.targets.some((t) => t.id === e.opensIn),
        `${e.id}: no target "${e.opensIn}"`,
      );
  const target = (id: string) => rulebook.targets.find((t) => t.id === id) ?? assert.fail(id);
  assert.equal(opensAsIs('https://maps.apple/p/bH_9MB3~JjGrFC', target('apple-maps')), true);
  assert.equal(opensAsIs('https://maps.apple/p/bH_9MB3~JjGrFC', target('apple-maps-search')), true, 'same app, other kind');
  assert.equal(opensAsIs('https://maps.apple/p/bH_9MB3~JjGrFC', target('google-maps')), false);
  assert.equal(opensAsIs('https://maps.app.goo.gl/AbC123xyz9', target('google-maps-search')), true);
  assert.equal(opensAsIs('https://maps.apple.com/?ll=1,2', target('apple-maps')), false, 'not a short link');
});

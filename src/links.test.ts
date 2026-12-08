import assert from 'node:assert/strict';
import { test } from 'node:test';
import examples from './first-link.examples.json' with { type: 'json' };
import { firstLink, MAX_LINK_LENGTH, magicLink, offers, readMagicLink } from './links.ts';

test('firstLink ignores a link longer than 8 KB: no real map link is, and a huge one could stall the extension', () => {
  const link = (n: number) => `https://maps.apple/p/${'a'.repeat(n - 21)}`;
  assert.equal(MAX_LINK_LENGTH, 8192);
  assert.equal(firstLink(`see ${link(8192)}`), link(8192));
  assert.equal(firstLink(`see ${link(8193)}`), null);
});

test('firstLink stays fast on a long run of punctuation inside a link (no regex backtracking)', () => {
  const start = performance.now();
  assert.equal(firstLink(`https://a${'!'.repeat(100_000)}x`), null);
  assert.ok(performance.now() - start < 1000);
});

test('firstLink takes the first http(s) link out of shared text (examples shared with the share extension)', () => {
  for (const { text, link } of examples) assert.equal(firstLink(text), link, JSON.stringify(text));
});

test('a Magic Link carries the source link in its fragment, so no server sees it (ADR 0008)', () => {
  const link = 'https://maps.apple.com/?ll=51.5,-0.12&q=Big Ben';
  const magic = magicLink(link, 'https://maps.openwith.app');
  assert.equal(magic, 'https://maps.openwith.app/o#u=https%3A%2F%2Fmaps.apple.com%2F%3Fll%3D51.5%2C-0.12%26q%3DBig%20Ben');
  assert.equal(readMagicLink(magic), link);
  assert.equal(readMagicLink(new URL(magic).hash), link);
});

test('readMagicLink reads only the fragment, which never reaches a server (ADR 0008)', () => {
  assert.equal(readMagicLink('https://o.example/o?x&u=https://maps.apple/p/x'), null);
  assert.equal(readMagicLink('u=https%3A%2F%2Fmaps.apple%2Fp%2Fx'), null);
  assert.equal(readMagicLink(''), null);
});

test('readMagicLink accepts only an http(s) source link', () => {
  assert.equal(readMagicLink('#u=javascript%3Aalert(1)'), null);
  assert.equal(readMagicLink('#x=1'), null);
  assert.equal(readMagicLink('#u=%E0%A4%A'), null);
});

test('offers: a web link where a target has one, an app button only for app-only targets, no files (ADR 0012)', () => {
  const o = offers('https://maps.apple.com/?ll=51.5,-0.12&q=Big+Ben');
  assert.equal(o.kind, 'targets');
  if (o.kind !== 'targets') return;
  assert.deepEqual(o.payload, { lat: '51.5', lng: '-0.12', name: 'Big Ben' });
  assert.deepEqual(
    o.links.map(({ target, url, app }) => [target.id, url, app]),
    [
      ['apple-maps', 'https://maps.apple.com/?ll=51.5,-0.12&q=Big%20Ben', false],
      ['google-maps', 'https://www.google.com/maps/search/?api=1&query=51.5,-0.12', false],
      ['organic-maps', 'om://map?v=1&ll=51.5,-0.12&n=Big%20Ben', true],
      ['osmand', 'https://osmand.net/map?pin=51.5,-0.12#16/51.5/-0.12', false],
      ['waze', 'https://www.waze.com/ul?ll=51.5,-0.12', false],
    ],
  );
});

test('offers: a short link needs the app (the page never expands), anything else is unknown', () => {
  assert.deepEqual(offers('https://maps.app.goo.gl/AbC123xyz9'), { kind: 'short' });
  assert.deepEqual(offers('https://example.com/'), { kind: 'unknown' });
});

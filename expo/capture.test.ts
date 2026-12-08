import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import examples from '../src/first-link.examples.json' with { type: 'json' };
import { MAX_LINK_LENGTH, TRAILING } from '../src/links.ts';
import { USER_AGENT } from '../src/route-source-link.ts';
import { SLOT_KEY, takeResponse, takeSlot } from './capture.ts';

function store(initial?: string) {
  const data = new Map(initial === undefined ? [] : [[SLOT_KEY, initial]]);
  return { get: (k: string) => data.get(k) ?? null, remove: (k: string) => void data.delete(k), data };
}

test('the slot is taken once: the newest captured link, then nothing', () => {
  const s = store('{"id":"A1","link":"https://maps.apple/p/x"}');
  assert.deepEqual(takeSlot(s), { id: 'A1', link: 'https://maps.apple/p/x' });
  assert.equal(takeSlot(s), null);
});

test('an empty or unreadable slot is nothing, and is cleared', () => {
  assert.equal(takeSlot(store()), null);
  const bad = store('not json');
  assert.equal(takeSlot(bad), null);
  assert.equal(bad.data.size, 0);
});

test('a tapped notification is handled once: iOS forgets the response and the notification leaves Notification Center', async () => {
  const calls: string[] = [];
  const notifications = {
    clearLastNotificationResponseAsync: async () => void calls.push('clear'),
    dismissNotificationAsync: async (id: string) => void calls.push(`dismiss ${id}`),
  };
  const response = (actionIdentifier: string) => ({
    actionIdentifier,
    notification: { request: { identifier: 'N1', content: { data: { id: 'A1', link: 'https://maps.apple/p/x' } } } },
  });
  assert.deepEqual(await takeResponse(response('choose'), notifications), { id: 'A1', link: 'https://maps.apple/p/x', choose: true });
  assert.deepEqual(calls, ['clear', 'dismiss N1']);
  assert.equal((await takeResponse(response('tap'), notifications))?.choose, false);
  assert.equal(await takeResponse(null, notifications), null);
  const other = { ...response('tap'), notification: { request: { identifier: 'N2', content: { data: {} } } } };
  assert.equal(await takeResponse(other, notifications), null, "another notification's response is not ours");
});

const swift = readFileSync(new URL('./targets/share/ShareViewController.swift', import.meta.url), 'utf8');
const raw = (name: string) => swift.match(new RegExp(`static let ${name} = #"(.*)"#`))?.[1];

test('the share extension keeps the same first link as firstLink (source guard: same patterns, same examples)', () => {
  const link = raw('linkPattern');
  assert.ok(link, 'linkPattern not found in ShareViewController.swift');
  assert.ok(swift.includes(`static let trailing = "${TRAILING}"`), 'the same trailing punctuation as TRAILING');
  assert.ok(link.includes('\\uFEFF'), 'ICU, unlike JavaScript, does not count U+FEFF as a space');
  const swiftFirstLink = (text: string) => {
    let s = text.match(new RegExp(link, 'i'))?.[0];
    while (s && TRAILING.includes(s.at(-1) as string)) s = s.slice(0, -1);
    return s ?? null;
  };
  for (const ex of examples) assert.equal(swiftFirstLink(ex.text), ex.link, JSON.stringify(ex.text));
});

test('the share extension ignores a link longer than firstLink allows (source guard)', () => {
  assert.ok(swift.includes(`static let maxLinkLength = ${MAX_LINK_LENGTH}`));
  assert.ok(swift.includes('link.utf16.count <= maxLinkLength'), 'counted as JavaScript counts length');
});

test('the share extension writes the slot the app reads', () => {
  assert.ok(swift.includes(`forKey: "${SLOT_KEY}"`));
});

test('the share extension warms a listed short link with ADR 0014’s request rules', () => {
  const warm = swift.slice(swift.indexOf('// Warm-up'));
  assert.ok(warm.includes('"OpenWithExpand"'), 'reads the listed patterns only');
  assert.ok(warm.includes('.caseInsensitive'), 'patterns run case-insensitive, as in the engine');
  assert.ok(warm.includes('"https:"'), 'https only');
  assert.ok(warm.includes('.ephemeral') && warm.includes('httpShouldSetCookies = false'), 'no cookies');
  assert.ok(warm.includes('completionHandler(nil)'), 'never follows a redirect');
  assert.ok(warm.includes(`"${USER_AGENT}"`), 'the same honest User-Agent');
  assert.ok(warm.includes('timeoutIntervalForRequest'), 'bounded');
});

test('the share extension explains the notification before iOS asks, and asks only on a tap', () => {
  const firstShare = swift.slice(swift.indexOf('case .notDetermined'), swift.indexOf('default:', swift.indexOf('case .notDetermined')));
  assert.ok(firstShare.includes("You'll get a notification to tap"), 'the one-line explainer');
  assert.ok(!firstShare.includes('requestAuthorization'), 'the system prompt waits for the tap, so it never covers the explainer');
  const ask = swift.slice(swift.indexOf('func ask('));
  assert.ok(ask.includes('UIAction') && ask.includes('requestAuthorization'), 'a button asks');
});

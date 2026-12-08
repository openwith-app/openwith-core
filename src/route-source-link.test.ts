import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { type Fetch, routeSourceLink } from './route-source-link.ts';

const noFetch: Fetch = () => assert.fail('must not fetch');

test('a link that holds its payload routes without any request', async () => {
  const r = await routeSourceLink(' https://maps.apple.com/?ll=48.8584,2.2945&q=Eiffel ', noFetch);
  assert.ok(r.ok);
  assert.equal(r.source.id, 'apple-maps');
  assert.deepEqual(r.payload, { lat: '48.8584', lng: '2.2945', name: 'Eiffel' });
  assert.equal(r.targets[0].id, 'apple-maps');
});

test('a link no rule knows is unknown, and is never requested', async () => {
  assert.deepEqual(await routeSourceLink('https://example.com/p/abc', noFetch), { ok: false, reason: 'unknown' });
});

type Hop = { status: number; location?: string } | Error;
/** A fake server: one canned answer per requested URL; records every request. */
function server(answers: Record<string, Hop>) {
  const requests: { url: string; init: Parameters<Fetch>[1] }[] = [];
  const fetch: Fetch = async (url, init) => {
    requests.push({ url, init });
    const a = answers[url];
    if (!a) assert.fail(`unexpected request ${url}`);
    if (a instanceof Error) throw a;
    return { status: a.status, headers: { get: (n) => (n.toLowerCase() === 'location' ? (a.location ?? null) : null) } };
  };
  return { fetch, requests };
}

const appleShort = 'https://maps.apple/p/bH_9MB3~JjGrFC';
const applePlace =
  'https://maps.apple.com/place?address=Great%20Russell%20Street,%20London&coordinate=51.519459,-0.126987&name=The%20British%20Museum&place-id=IC97C731EC7408E3D&map=explore';

test('a listed short link is requested once, privately, and its redirect is routed', async () => {
  const s = server({ [appleShort]: { status: 301, location: applePlace } });
  const r = await routeSourceLink(appleShort, s.fetch);
  assert.ok(r.ok);
  assert.deepEqual(r.payload, { lat: '51.519459', lng: '-0.126987', name: 'The British Museum' });
  assert.equal(s.requests.length, 1);
  const { init } = s.requests[0];
  assert.equal(init.method, 'GET');
  assert.equal(init.redirect, 'manual');
  assert.equal(init.credentials, 'omit');
  assert.match(init.headers['User-Agent'], /OpenWith/);
});

const googleShort = 'https://maps.app.goo.gl/AbC123xyz9';

test('a redirect to a host no rule lists is read but never requested', async () => {
  const s = server({ [googleShort]: { status: 302, location: 'https://tracker.example/p?id=1' } });
  assert.deepEqual(await routeSourceLink(googleShort, s.fetch), { ok: false, reason: 'unknown' });
  assert.equal(s.requests.length, 1);
});

test('listed short links that redirect to each other are followed, at most 3 requests', async () => {
  const a = 'https://goo.gl/maps/A1';
  const b = 'https://goo.gl/maps/B2';
  const c = 'https://goo.gl/maps/C3';
  const chain = server({ [a]: { status: 301, location: b }, [b]: { status: 301, location: applePlace } });
  assert.ok((await routeSourceLink(a, chain.fetch)).ok);
  const loop = server({ [a]: { status: 301, location: b }, [b]: { status: 301, location: c }, [c]: { status: 301, location: a } });
  assert.deepEqual(await routeSourceLink(a, loop.fetch), { ok: false, reason: 'unknown' });
  assert.equal(loop.requests.length, 3);
});

test('an http short link is requested over https; a relative Location resolves against it', async () => {
  const s = server({
    'https://maps.apple/p/Rel1': { status: 301, location: '/p/Rel2' },
    'https://maps.apple/p/Rel2': { status: 301, location: applePlace },
  });
  assert.ok((await routeSourceLink('http://maps.apple/p/Rel1', s.fetch)).ok);
  assert.deepEqual(
    s.requests.map((r) => r.url),
    ['https://maps.apple/p/Rel1', 'https://maps.apple/p/Rel2'],
  );
});

test('a Google consent wall is not requested: its continue= link is routed instead (ADR 0014)', async () => {
  const consent = `https://consent.google.com/m?continue=${encodeURIComponent('https://maps.google.com?q=Caf%C3%A9+Odeon,+Z%C3%BCrich&ftid=0x1:0x2')}&gl=CH&hl=de`;
  const s = server({ [googleShort]: { status: 302, location: consent } });
  const r = await routeSourceLink(googleShort, s.fetch);
  assert.ok(r.ok);
  assert.deepEqual(r.payload, { query: 'Café Odeon, Zürich' });
  assert.equal(s.requests.length, 1);
});

test("only Google's own consent hosts are unwrapped; a look-alike is just an unknown link", async () => {
  const link = encodeURIComponent('https://maps.google.com?q=Odeon');
  for (const host of ['consent.google.com', 'consent.google.de', 'consent.google.co.uk', 'consent.google.com.br']) {
    const s = server({ [googleShort]: { status: 302, location: `https://${host}/m?continue=${link}` } });
    assert.ok((await routeSourceLink(googleShort, s.fetch)).ok, host);
  }
  for (const host of ['consent.google.evil.com', 'consent.google.com.evil.net', 'consent.google.example']) {
    const s = server({ [googleShort]: { status: 302, location: `https://${host}/m?continue=${link}` } });
    assert.deepEqual(await routeSourceLink(googleShort, s.fetch), { ok: false, reason: 'unknown' }, host);
  }
});

test('no redirect, a network error or a missing Location is unreachable, with no retry', async () => {
  for (const answer of [{ status: 200 }, { status: 404 }, { status: 301 }, new TypeError('Network request failed')]) {
    const s = server({ [googleShort]: answer });
    assert.deepEqual(await routeSourceLink(googleShort, s.fetch), { ok: false, reason: 'unreachable' });
    assert.equal(s.requests.length, 1);
  }
});

test('a request that hangs is aborted after 8 s and reported unreachable', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    let aborted = false;
    const hang: Fetch = (_url, { signal }) =>
      new Promise((_, reject) =>
        signal.addEventListener('abort', () => {
          aborted = true;
          reject(new Error('aborted'));
        }),
      );
    const r = routeSourceLink(googleShort, hang);
    await Promise.resolve();
    mock.timers.tick(7999);
    assert.equal(aborted, false);
    mock.timers.tick(1);
    assert.deepEqual(await r, { ok: false, reason: 'unreachable' });
    assert.ok(aborted);
  } finally {
    mock.timers.reset();
  }
});

test('all requests together get 10 s', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const slow: Fetch = (url, { signal }) =>
      new Promise((resolve, reject) => {
        const t = setTimeout(() => resolve({ status: 301, headers: { get: () => url.replace(/\d$/, (d) => `${+d + 1}`) } }), 3900);
        signal.addEventListener('abort', () => {
          clearTimeout(t);
          reject(new Error('aborted'));
        });
      });
    const r = routeSourceLink('https://goo.gl/maps/A1', slow);
    for (let i = 0; i < 11; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      mock.timers.tick(1000);
    }
    assert.deepEqual(await r, { ok: false, reason: 'unreachable' });
  } finally {
    mock.timers.reset();
  }
});

test('a fetch that ignores the abort still times out', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const r = routeSourceLink(googleShort, () => new Promise(() => {}));
    await Promise.resolve();
    mock.timers.tick(8000);
    assert.deepEqual(await r, { ok: false, reason: 'unreachable' });
  } finally {
    mock.timers.reset();
  }
});

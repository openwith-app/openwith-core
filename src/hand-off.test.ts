import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type File, gpx, handOff } from './hand-off.ts';
import { rulebook } from './rulebook.ts';

test('gpx cleans a crafted place name: valid XML, a short visible file name, no spoofed extension', () => {
  const named = (name: string) => gpx({ lat: '1', lng: '2', name });
  assert.equal(named('a\u0000b\u001fc\u007f\u0085\uffff').name, 'abc.gpx');
  assert.ok(named('a\u0000b').content.includes('<name>ab</name>'));
  assert.equal(named('Place\u202excp.exe').name, 'Placexcp.exe.gpx');
  assert.equal(named('\u2066x\u2069\u200f').name, 'x.gpx');
  assert.equal(named('..hidden').name, 'hidden.gpx');
  assert.equal(named('x'.repeat(400)).name, `${'x'.repeat(100)}.gpx`);
  assert.equal(named('😀'.repeat(150)).name, `${'😀'.repeat(100)}.gpx`, 'never splits a character');
  assert.deepEqual([named('\u0000.').name, named('\u0000.').content.includes('<name>')], ['Place.gpx', false]);
});

test('gpx writes one waypoint, XML-escaped, named after the place', () => {
  assert.deepEqual(gpx({ lat: '51.5007', lng: '-0.1246', name: 'Fish & <Chips>' }), {
    name: 'Fish & <Chips>.gpx',
    type: 'application/gpx+xml',
    content:
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<gpx version="1.1" creator="OpenWith" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      '  <wpt lat="51.5007" lon="-0.1246"><name>Fish &amp; &lt;Chips&gt;</name></wpt>\n' +
      '</gpx>\n',
  });
  assert.equal(gpx({ lat: '1', lng: '2' }).content.includes('<name>'), false);
  assert.equal(gpx({ lat: '1', lng: '2' }).name, 'Place.gpx');
});

const place = { lat: '51.5', lng: '-0.12', name: 'Big Ben' };
const sourceLink = 'https://maps.apple.com/?ll=51.5,-0.12&q=Big+Ben';
const target = (id: string) => {
  const t = rulebook.targets.find((x) => x.id === id);
  assert.ok(t, id);
  return t;
};

/** A fake device: `installed` apps open, https always opens (Safari), everything is recorded. */
function device(installed: string[] = []) {
  const log: string[] = [];
  return {
    log,
    open: async (url: string) => {
      log.push(`open ${url}`);
      return url.startsWith('https:') || installed.some((s) => url.startsWith(`${s}:`));
    },
    copy: async (text: string) => {
      log.push(`copy ${text}`);
    },
    shareFile: async (file: File) => {
      log.push(`share ${file.name}`);
    },
  };
}

const run = (id: string, d: ReturnType<typeof device>) => handOff(target(id), place, sourceLink, d.open, d.copy, d.shareFile);

test('an installed app opens at once', async () => {
  const d = device(['om']);
  assert.equal(await run('organic-maps', d), 'app');
  assert.deepEqual(d.log, ['open om://map?v=1&ll=51.5,-0.12&n=Big%20Ben']);
});

test('a missing app falls back to its web link', async () => {
  const d = device();
  assert.equal(await run('google-maps', d), 'web');
  assert.deepEqual(d.log, ['open comgooglemaps://?q=51.5,-0.12', 'open https://www.google.com/maps/search/?api=1&query=51.5,-0.12']);
});

test('a missing app-only target copies the source link, not its own link (ADR 0013)', async () => {
  const d = device();
  assert.equal(await run('organic-maps', d), 'copy');
  assert.deepEqual(d.log, ['open om://map?v=1&ll=51.5,-0.12&n=Big%20Ben', `copy ${sourceLink}`]);
});

test('open() throwing counts as not opened', async () => {
  const d = device();
  const throwing = async (url: string) => {
    if (url.startsWith('comgooglemaps:')) throw new Error('No app');
    return d.open(url);
  };
  assert.equal(await handOff(target('google-maps'), place, sourceLink, throwing, d.copy, d.shareFile), 'web');
});

test('a file target is written and shared, never opened (ADR 0012)', async () => {
  const d = device();
  assert.equal(await run('gpx', d), 'file');
  assert.deepEqual(d.log, ['share Big Ben.gpx']);
});

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const { querySchemes } = createRequire(import.meta.url)('../app.plugin.cjs') as {
  querySchemes: (existing: string[], kinds: string[]) => string[];
};

test("the wrapper declares its targets' app schemes once, after any already declared", () => {
  assert.deepEqual(querySchemes(['fb', 'maps'], ['place', 'place-search']), ['fb', 'maps', 'comgooglemaps', 'om', 'osmandmaps', 'waze']);
  assert.deepEqual(querySchemes([], ['song']), []);
});

test('the build fails above 25 query schemes in the merged Info.plist (ADR 0007)', () => {
  const many = Array.from({ length: 22 }, (_, i) => `s${i}`);
  assert.equal(querySchemes(many.slice(0, 20), ['place']).length, 25);
  assert.throws(() => querySchemes(many, ['place']), /27 LSApplicationQueriesSchemes.*at most 25/);
});

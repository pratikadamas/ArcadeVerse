const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDateMs, getFreshIds, filterFresh } = require('../assets/js/catalog-new-batch-pill.js');

const reg = [
  { id: 'a', addedAt: '2026-12-08' },
  { id: 'b', releaseDate: '2026-11-30' },
  { id: 'edge', date: '2026-11-24' },
  { id: 'old', addedAt: '2026-11-23' },
  { id: 'bad', addedAt: 'not-a-date' },
  { id: 'none' },
  null,
];

test('parseDateMs is resilient to invalid input', () => {
  assert.ok(Number.isFinite(parseDateMs('2026-12-08')));
  for (const v of ['nope', '', null, undefined, {}, [], NaN]) assert.ok(Number.isNaN(parseDateMs(v)));
});

test('getFreshIds uses a 14 day window ending at the newest game', () => {
  assert.deepEqual(getFreshIds(reg), ['a', 'b', 'edge']);
  assert.deepEqual(getFreshIds(reg, 9), ['a', 'b']);
});

test('getFreshIds falls back to the registry tail when no dates exist', () => {
  const undated = [{ id: '1' }, { id: '2' }, { id: '3' }, { id: 'x', addedAt: 'bad' }];
  assert.deepEqual(getFreshIds(undated, 14, 2), ['3', 'x']);
  assert.deepEqual(getFreshIds([], 14, 2), []);
  assert.deepEqual(getFreshIds(undefined), []);
});

test('filterFresh does not mutate the registry and returns a new array', () => {
  const snapshot = JSON.stringify(reg);
  const out = filterFresh(reg);
  assert.equal(JSON.stringify(reg), snapshot);
  assert.notEqual(out, reg);
  assert.deepEqual(out.map((g) => g.id), ['a', 'b', 'edge']);
  out.pop();
  assert.equal(JSON.stringify(reg), snapshot);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { PLAY_PREFIX, readPlayCount, sortByPlayFrequency } = require('../assets/js/catalog-play-frequency-sort.js');

test('readPlayCount handles corrupted counters safely', () => {
  const mock = { getItem: (k) => (k === PLAY_PREFIX + 'a' ? 'not-a-number' : '7') };
  assert.equal(readPlayCount(mock, 'a'), 0);
  assert.equal(readPlayCount(mock, 'b'), 7);
});

test('sortByPlayFrequency sorts immutably and preserves zero-play tie order', () => {
  const games = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const mock = { getItem: (k) => (k === PLAY_PREFIX + 'b' ? '5' : '0') };
  const most = sortByPlayFrequency(games, 'most-played', mock);
  assert.deepEqual(most.map((g) => g.id), ['b', 'a', 'c']);
  assert.deepEqual(games.map((g) => g.id), ['a', 'b', 'c']);

  const least = sortByPlayFrequency(games, 'least-played', mock);
  assert.deepEqual(least.map((g) => g.id), ['a', 'c', 'b']);
});

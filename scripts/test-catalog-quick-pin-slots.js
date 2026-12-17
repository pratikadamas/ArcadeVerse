const test = require('node:test');
const assert = require('node:assert/strict');
const {
  STORAGE_KEY,
  loadPinnedSlots,
  pinGame,
  unpinGame
} = require('../assets/js/catalog-quick-pin-slots.js');

test('pinGame enforces 3-slot cap with LRU eviction', () => {
  let slots = [];
  slots = pinGame(slots, 'g1');
  slots = pinGame(slots, 'g2');
  slots = pinGame(slots, 'g3');
  slots = pinGame(slots, 'g4');
  assert.deepEqual(slots, ['g4', 'g3', 'g2']);
  slots = unpinGame(slots, 'g3');
  assert.deepEqual(slots, ['g4', 'g2']);
});

test('loadPinnedSlots recovers from corrupted JSON and prunes stale IDs', () => {
  const badStorage = { getItem: () => '{bad-json' };
  assert.deepEqual(loadPinnedSlots(badStorage, ['g1']), []);

  const staleStorage = { getItem: (k) => (k === STORAGE_KEY ? '["g1","stale","g2"]' : null) };
  assert.deepEqual(loadPinnedSlots(staleStorage, ['g1', 'g2']), ['g1', 'g2']);
});

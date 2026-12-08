const test = require('node:test');
const assert = require('node:assert/strict');
const { shouldAnimate, createFavoritesStore } = require('../assets/js/favorite-pop-fx.js');

test('favorites store serializes cleanly and shouldAnimate respects reduced motion', () => {
  assert.equal(shouldAnimate(() => ({ matches: true })), false);
  assert.equal(shouldAnimate(() => ({ matches: false })), true);

  const map = new Map();
  const mockStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
  const store = createFavoritesStore({ storage: mockStorage });
  assert.equal(store.toggle('tetris'), true);
  assert.equal(store.count(), 1);
  assert.equal(store.toggle('tetris'), false);
  assert.equal(store.count(), 0);
});

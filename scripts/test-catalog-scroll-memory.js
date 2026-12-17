const test = require('node:test');
const assert = require('node:assert/strict');
const { STORAGE_KEY, saveSnapshot, loadSnapshot, clampScrollY } = require('../assets/js/catalog-scroll-memory.js');

test('saveSnapshot and loadSnapshot enforce TTL expiry, coordinate clamping, and JSON recovery', () => {
  const store = new Map();
  const mock = { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v) };

  saveSnapshot(mock, { category: 'puzzle', query: 'orb', scrollY: 420 }, 1000);
  const loaded = loadSnapshot(mock, 2000, 5000);
  assert.deepEqual(loaded, { category: 'puzzle', query: 'orb', scrollY: 420, savedAt: 1000 });

  assert.equal(loadSnapshot(mock, 10000, 5000), null);
  assert.equal(clampScrollY(-50), 0);

  store.set(STORAGE_KEY, '{corrupted');
  assert.equal(loadSnapshot(mock, 2000, 5000), null);
});

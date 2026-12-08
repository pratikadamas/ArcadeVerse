const test = require('node:test');
const assert = require('node:assert/strict');
const { createUpNextQueue } = require('../assets/js/up-next-queue.js');

test('up-next queue enforces max 5 cap, deduplication, and FIFO popNext', () => {
  const map = new Map();
  const mockStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
  const q = createUpNextQueue({ storage: mockStorage });
  for (let i = 1; i <= 6; i++) {
    const ok = q.add({ id: `g${i}`, title: `Game ${i}` });
    assert.equal(ok, i <= 5);
  }
  assert.equal(q.add({ id: 'g1', title: 'Game 1' }), false);
  assert.equal(q.list().length, 5);
  assert.equal(q.popNext().id, 'g1');
  assert.equal(q.list().length, 4);
});

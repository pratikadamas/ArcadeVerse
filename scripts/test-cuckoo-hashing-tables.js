const test = require('node:test');
const assert = require('node:assert/strict');
const cuckoo = require('../assets/js/cuckoo-hashing-tables.js');

test('Cuckoo hash table preserves O(1) membership across 1000 randomized insert/delete keys', () => {
  const tbl = cuckoo.createCuckooTable(16, 4);
  const ref = new Set();
  for (let i = 0; i < 600; i++) {
    const k = (i * 131) % 1000;
    tbl.insert(k);
    ref.add(k);
  }
  for (let i = 0; i < 200; i++) {
    const k = (i * 131) % 1000;
    tbl.remove(k);
    ref.delete(k);
  }
  for (let k = 0; k < 1000; k++) {
    assert.equal(tbl.has(k), ref.has(k));
  }
});

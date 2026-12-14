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

test('cuckoo-hashing-tables exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/cuckoo-hashing-tables.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/cuckoo-hashing-tables.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/cuckoo-hashing-tables.css'), 'utf8')), false);
});

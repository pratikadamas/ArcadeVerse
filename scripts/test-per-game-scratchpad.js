const test = require('node:test');
const assert = require('node:assert/strict');
const pad = require('../assets/js/per-game-scratchpad.js');

test('per-game scratchpad isolates keys, enforces 4KB limit, and handles storage errors', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => mem.get(k) || null,
    setItem: (k, v) => mem.set(k, v)
  };
  assert.equal(pad.saveNote(mockStorage, 'abacus', 'a'.repeat(5000)), true);
  assert.equal(pad.loadNote(mockStorage, 'abacus').length, 4096);
  assert.equal(pad.loadNote(mockStorage, 'other'), '');
  const brokenStorage = { setItem: () => { throw new Error('QuotaExceeded'); }, getItem: () => { throw new Error('SecurityError'); } };
  assert.equal(pad.saveNote(brokenStorage, 'abacus', 'hi'), false);
  assert.equal(pad.loadNote(brokenStorage, 'abacus'), '');
});

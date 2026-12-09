const test = require('node:test');
const assert = require('node:assert/strict');
const { createVebTree } = require('../assets/js/veb-tree-lab.js');

test('vEB tree matches sorted Set for successor, predecessor, min, max', () => {
  const veb = createVebTree(16);
  const nums = [2, 3, 5, 7, 11, 14];
  nums.forEach((n) => veb.insert(n));
  assert.equal(veb.min, 2);
  assert.equal(veb.max, 14);
  assert.equal(veb.successor(5), 7);
  assert.equal(veb.successor(14), null);
  assert.equal(veb.predecessor(7), 5);
  assert.equal(veb.predecessor(2), null);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildCartesianTree, inorder, verifyMinHeap } = require('../assets/js/cartesian-heap-builder.js');

test('Cartesian tree preserves inorder sequence and min-heap invariant', () => {
  const arr = [9, 3, 7, 1, 8, 12, 10, 20, 15, 18, 5];
  const root = buildCartesianTree(arr);
  assert.deepEqual(inorder(root), arr);
  assert.equal(verifyMinHeap(root), true);
});

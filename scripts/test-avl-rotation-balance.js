const test = require('node:test');
const assert = require('node:assert/strict');
const avl = require('../assets/js/avl-rotation-balance.js');

test('AVL tree maintains sorted inorder and |bf| <= 1 across 500 mixed insertions and deletions', () => {
  let root = null;
  const trace = [];
  for (let i = 0; i < 300; i++) {
    root = avl.insert(root, (i * 73) % 250, trace);
  }
  for (let i = 0; i < 200; i++) {
    root = avl.remove(root, (i * 41) % 250, trace);
  }
  assert.equal(avl.isBalanced(root), true);
  const arr = avl.inorder(root);
  for (let i = 1; i < arr.length; i++) {
    assert.ok(arr[i - 1] < arr[i]);
  }
});

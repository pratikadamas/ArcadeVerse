const test = require('node:test');
const assert = require('node:assert/strict');
const Treap = require('../assets/js/treap-split-merge-lab.js');

test('Treap maintains BST inorder, max-heap priority, and merge(split(T, k)) round-trip', () => {
  let t = null;
  const keys = [10, 4, 15, 2, 7, 12, 20];
  keys.forEach((k, i) => { t = Treap.insert(t, k, (i * 29 + 13) % 97); });

  assert.deepEqual(Treap.inorder(t), [2, 4, 7, 10, 12, 15, 20]);
  assert.equal(Treap.isValidHeap(t), true);

  const [l, r] = Treap.split(t, 10);
  assert.deepEqual(Treap.inorder(l), [2, 4, 7, 10]);
  assert.deepEqual(Treap.inorder(r), [12, 15, 20]);

  const merged = Treap.merge(l, r);
  assert.deepEqual(Treap.inorder(merged), [2, 4, 7, 10, 12, 15, 20]);
  assert.equal(Treap.isValidHeap(merged), true);
});

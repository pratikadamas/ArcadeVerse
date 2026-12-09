const test = require('node:test');
const assert = require('node:assert/strict');
const { createSplayTree } = require('../assets/js/splay-tree-lab.js');

test('Splay Tree preserves BST inorder and promotes accessed key to root', () => {
  const st = createSplayTree();
  [10, 20, 30, 40, 50].forEach((k) => st.insert(k));
  assert.deepEqual(st.inorder(), [10, 20, 30, 40, 50]);

  const found = st.find(10);
  assert.equal(found.key, 10);
  assert.equal(st.getRoot().key, 10);
  assert.deepEqual(st.inorder(), [10, 20, 30, 40, 50]);
});

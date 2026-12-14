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

test('avl-rotation-balance exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/avl-rotation-balance.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/avl-rotation-balance.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/avl-rotation-balance.css'), 'utf8')), false);
});

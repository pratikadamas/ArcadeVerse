const test = require('node:test');
const assert = require('node:assert');
const { BPlusTree } = require('../assets/js/bplus-tree-lab.js');

test('Order-4 B+ Tree inserts keys and splits leaves and internals maintaining depth invariants', () => {
  const tree = new BPlusTree(4);
  const keys = [10, 20, 5, 15, 25, 30, 8, 12, 18, 22];

  for (const k of keys) {
    tree.insert(k, `val_${k}`);
  }

  const validation = tree.validate();
  assert.strictEqual(validation.valid, true);
  assert.strictEqual(validation.keyCount, 10);
});

test('Search traverses internal nodes to locate exact leaf key', () => {
  const tree = new BPlusTree(3);
  for (let i = 1; i <= 20; i++) {
    tree.insert(i, `val_${i}`);
  }

  const s15 = tree.search(15);
  assert.strictEqual(s15.found, true);
  assert.strictEqual(s15.value, 'val_15');

  const s99 = tree.search(99);
  assert.strictEqual(s99.found, false);
});

test('Range scan traverses leaf sibling linked list efficiently', () => {
  const tree = new BPlusTree(4);
  for (let i = 1; i <= 50; i++) {
    tree.insert(i, i * 10);
  }

  const { results, visitedLeaves } = tree.rangeScan(12, 24);
  assert.strictEqual(results.length, 13); // 12 through 24 inclusive
  assert.strictEqual(results[0].key, 12);
  assert.strictEqual(results[results.length - 1].key, 24);
  assert.strictEqual(visitedLeaves.length >= 2, true);
});

test('Deletion removes keys and preserves sorted order and invariants', () => {
  const tree = new BPlusTree(4);
  for (let i = 1; i <= 25; i++) {
    tree.insert(i, i);
  }

  tree.delete(10);
  tree.delete(20);
  tree.delete(5);

  assert.strictEqual(tree.search(10).found, false);
  assert.strictEqual(tree.search(20).found, false);
  assert.strictEqual(tree.search(5).found, false);
  assert.strictEqual(tree.search(15).found, true);

  const validation = tree.validate();
  assert.strictEqual(validation.valid, true);
  assert.strictEqual(validation.keyCount, 22);
});

test('Bulk random insertion and deletion test suite', () => {
  const tree = new BPlusTree(3);
  const items = [];
  for (let i = 1; i <= 60; i++) items.push(i);

  // Shuffle
  items.sort(() => Math.random() - 0.5);

  for (const k of items) {
    tree.insert(k, k);
  }
  assert.strictEqual(tree.validate().valid, true);

  // Delete first 20 items
  for (let i = 0; i < 20; i++) {
    tree.delete(items[i]);
  }
  assert.strictEqual(tree.validate().valid, true);
});

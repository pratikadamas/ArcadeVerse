const test = require('node:test');
const assert = require('node:assert');
const { RED, BLACK, RedBlackTree, layout } = require('../assets/js/red-black-tree-lab.js');

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

function assertValid(tree, label) {
  const report = tree.validate();
  assert.deepStrictEqual(report.errors, [], label);
}

test('invariants hold after every step of random insert and delete sequences', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const random = seeded(seed);
    const tree = new RedBlackTree();
    const model = new Set();
    for (let i = 0; i < 600; i += 1) {
      const key = Math.floor(random() * 120);
      if (random() < 0.6) {
        assert.strictEqual(tree.insert(key), !model.has(key));
        model.add(key);
      } else {
        assert.strictEqual(tree.delete(key), model.has(key));
        model.delete(key);
      }
      assertValid(tree, 'seed ' + seed + ' operation ' + i);
    }
    assert.deepStrictEqual(tree.keys(), Array.from(model).sort((a, b) => a - b));
  }
});

test('deleting every key returns to an empty valid tree', () => {
  const tree = new RedBlackTree();
  const keys = Array.from({ length: 128 }, (_, i) => (i * 37) % 128);
  keys.forEach((key) => tree.insert(key));
  keys.forEach((key) => {
    assert.ok(tree.delete(key));
    assertValid(tree, 'after deleting ' + key);
  });
  assert.strictEqual(tree.size, 0);
  assert.strictEqual(tree.snapshot(), null);
});

test('sorted input stays balanced', () => {
  const tree = new RedBlackTree();
  for (let key = 1; key <= 1023; key += 1) tree.insert(key);
  const { depth } = layout(tree.snapshot());
  assert.ok(depth + 1 <= 2 * Math.log2(1024), 'height ' + (depth + 1) + ' exceeds the bound');
});

test('steps name the fix-up case and keep a snapshot of each state', () => {
  const tree = new RedBlackTree();
  [10, 5, 15].forEach((key) => tree.insert(key));
  tree.steps = [];
  tree.insert(1);
  assert.ok(tree.steps.some((step) => step.message.startsWith('Uncle Red')));

  const triangle = new RedBlackTree();
  [10, 5, 7].forEach((key) => triangle.insert(key));
  const messages = triangle.steps.map((step) => step.message);
  assert.ok(messages.some((message) => message.startsWith('Triangle')));
  assert.ok(messages.some((message) => message.startsWith('Line rotation')));
  const last = triangle.steps[triangle.steps.length - 1].tree;
  assert.deepStrictEqual([last.key, last.color, last.left.color, last.right.color], [7, BLACK, RED, RED]);
  const first = triangle.steps[0].tree;
  assert.strictEqual(first.left, null, 'earlier snapshots must not change later');
});

test('duplicates, missing keys and bad input are rejected', () => {
  const tree = new RedBlackTree();
  assert.strictEqual(tree.insert(NaN), false);
  assert.strictEqual(tree.insert(3), true);
  assert.strictEqual(tree.insert(3), false);
  assert.strictEqual(tree.delete(9), false);
  assert.strictEqual(tree.contains(3), true);
});

test('validate reports a broken tree', () => {
  const tree = new RedBlackTree();
  [10, 5, 15].forEach((key) => tree.insert(key));
  tree.root.color = RED;
  assert.strictEqual(tree.validate().valid, false);
});

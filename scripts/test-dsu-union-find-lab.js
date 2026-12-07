const test = require('node:test');
const assert = require('node:assert');
const { DSU, STRATEGIES, layoutForest, mulberry32 } = require('../assets/js/dsu-union-find-lab.js');

const CONFIGS = Object.keys(STRATEGIES).map((k) => [k, STRATEGIES[k]]);

// Reference: adjacency lists + BFS component labelling.
function bfsLabels(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  const label = new Array(n).fill(-1);
  let count = 0;
  for (let s = 0; s < n; s++) {
    if (label[s] !== -1) continue;
    const queue = [s];
    label[s] = count;
    while (queue.length) {
      const u = queue.shift();
      for (const w of adj[u]) {
        if (label[w] === -1) {
          label[w] = count;
          queue.push(w);
        }
      }
    }
    count++;
  }
  return { label, count };
}

test('singletons start as n components and union merges them', () => {
  const d = new DSU(6, STRATEGIES.full);
  assert.strictEqual(d.components, 6);
  assert.strictEqual(d.union(0, 1).merged, true);
  assert.strictEqual(d.union(2, 3).merged, true);
  assert.strictEqual(d.components, 4);
  assert.strictEqual(d.union(1, 0).merged, false);
  assert.strictEqual(d.components, 4);
  assert.ok(d.connected(0, 1));
  assert.ok(!d.connected(1, 2));
  d.union(1, 3);
  assert.strictEqual(d.components, 3);
  assert.ok(d.connected(0, 2));
});

test('naive chain is deep and find() with compression flattens it to the root', () => {
  const n = 10;
  const d = new DSU(n, STRATEGIES.compress);
  for (let i = 0; i < n - 1; i++) d.union(i, i + 1);
  assert.strictEqual(d.depthOf(0), n - 1);
  const first = d.find(0);
  assert.strictEqual(first.root, n - 1);
  assert.strictEqual(first.hops, n - 1);
  // every node that was on the path now points directly at the root
  for (const node of first.path) {
    if (node !== first.root) assert.strictEqual(d.parent[node], first.root);
  }
  assert.strictEqual(first.rewired.length, n - 2);
  const second = d.find(0);
  assert.strictEqual(second.hops, 1);
  assert.deepStrictEqual(second.rewired, []);
});

test('find() without compression leaves the parent array untouched', () => {
  const d = new DSU(8, STRATEGIES.naive);
  for (let i = 0; i < 7; i++) d.union(i, i + 1);
  const before = d.snapshot();
  const r = d.find(0);
  assert.strictEqual(r.hops, 7);
  assert.deepStrictEqual(d.snapshot(), before);
});

test('union-by-rank keeps depth at or below floor(log2 n) on a chain of unions', () => {
  const n = 64;
  const d = new DSU(n, STRATEGIES.rank);
  for (let i = 0; i < n - 1; i++) d.union(i, i + 1);
  assert.ok(d.maxDepth() <= Math.floor(Math.log2(n)));
  const naive = new DSU(n, STRATEGIES.naive);
  for (let i = 0; i < n - 1; i++) naive.union(i, i + 1);
  assert.strictEqual(naive.maxDepth(), n - 1);
});

test('rejects out-of-range nodes', () => {
  const d = new DSU(4);
  assert.throws(() => d.find(4), RangeError);
  assert.throws(() => d.union(-1, 2), RangeError);
  assert.throws(() => new DSU(0), RangeError);
});

test('property: random sequences match a BFS reference for every strategy', () => {
  for (const [name, cfg] of CONFIGS) {
    for (let seed = 1; seed <= 25; seed++) {
      const rand = mulberry32(seed * 7919);
      const n = 2 + Math.floor(rand() * 30);
      const d = new DSU(n, cfg);
      const edges = [];
      const ops = 5 + Math.floor(rand() * 60);
      for (let k = 0; k < ops; k++) {
        const a = Math.floor(rand() * n);
        const b = Math.floor(rand() * n);
        if (rand() < 0.6) {
          d.union(a, b);
          edges.push([a, b]);
        } else {
          const sumBefore = d.sumDepth();
          const first = d.find(a);
          const second = d.find(a);
          // idempotent: same root, parents unchanged by the second call
          assert.strictEqual(second.root, first.root, name);
          assert.deepStrictEqual(second.rewired, [], name);
          if (cfg.compress) {
            assert.ok(second.hops <= first.hops, name + ' hops must not grow');
            assert.ok(second.hops <= 1, name + ' compressed path is one hop');
            assert.ok(d.sumDepth() <= sumBefore, name + ' total depth must not grow');
          } else {
            assert.strictEqual(second.hops, first.hops, name);
          }
        }
        const ref = bfsLabels(n, edges);
        assert.strictEqual(d.components, ref.count, name + ' component count');
      }
      const ref = bfsLabels(n, edges);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          assert.strictEqual(d.connected(i, j), ref.label[i] === ref.label[j], name + ' connectivity');
        }
      }
      // parent graph is a forest: every node reaches a root, roots == components
      let roots = 0;
      for (let i = 0; i < n; i++) if (d.parent[i] === i) roots++;
      assert.strictEqual(roots, d.components, name);
      if (cfg.rank) {
        for (let i = 0; i < n; i++) {
          assert.ok(d.rank[i] <= Math.floor(Math.log2(n)), name + ' rank bound');
          if (!cfg.compress) assert.ok(d.depthOf(i) <= d.rank[d.peekRoot(i)], name + ' depth <= rank');
        }
      }
    }
  }
});

test('hop counters add up across operations', () => {
  const d = new DSU(6, STRATEGIES.naive);
  d.union(0, 1);
  d.union(1, 2);
  const lastTotal = d.totalHops;
  const r = d.find(0);
  assert.strictEqual(d.lastHops, r.hops);
  assert.strictEqual(d.totalHops, lastTotal + r.hops);
});

test('layoutForest places children below parents with finite coordinates', () => {
  const parent = [0, 0, 0, 1, 1, 5, 5, 7];
  const lay = layoutForest(parent);
  assert.deepStrictEqual(lay.roots, [0, 5, 7]);
  for (let i = 0; i < parent.length; i++) {
    assert.ok(Number.isFinite(lay.x[i]) && lay.x[i] > 0 && lay.x[i] < 1);
    if (parent[i] !== i) assert.strictEqual(lay.depth[i], lay.depth[parent[i]] + 1);
  }
  assert.strictEqual(lay.maxDepth, 2);
  const chain = layoutForest(Array.from({ length: 5000 }, (_, i) => (i === 4999 ? 4999 : i + 1)));
  assert.strictEqual(chain.maxDepth, 4999);
});

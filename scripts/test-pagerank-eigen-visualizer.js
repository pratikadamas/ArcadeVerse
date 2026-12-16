const test = require('node:test');
const assert = require('node:assert/strict');
const { solvePageRank } = require('../assets/js/pagerank-eigen-visualizer.js');

test('PageRank preserves L1 probability sum = 1.0 with dangling nodes and converges', () => {
  const adj = [[1, 2], [2], [0], []]; // node 3 is dangling
  const res = solvePageRank(adj, 0.85, 1e-8, 150);
  const sum = res.ranks.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1.0) < 1e-9, `Expected L1 sum 1.0, got ${sum}`);
  assert.ok(res.l1Diff <= 1e-8);
});

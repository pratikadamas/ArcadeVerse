const test = require('node:test');
const assert = require('node:assert/strict');
const SP = require('../assets/js/shortest-path-matrix-lab.js');

test('Bellman-Ford computes shortest paths with negative weights and detects negative cycles', () => {
  const res = SP.bellmanFord(4, [
    [0, 1, 5],
    [0, 2, 2],
    [2, 1, -1],
    [1, 3, 3]
  ], 0);
  assert.equal(res.hasNegativeCycle, false);
  assert.deepEqual(res.dist, [0, 1, 2, 4]);

  const neg = SP.bellmanFord(3, [
    [0, 1, 1],
    [1, 2, -2],
    [2, 0, -1]
  ], 0);
  assert.equal(neg.hasNegativeCycle, true);
});

test('Floyd-Warshall computes all-pairs shortest distances and reconstructs paths', () => {
  const fw = SP.floydWarshall(4, [
    [0, 1, 3],
    [1, 2, 2],
    [0, 2, 10],
    [2, 3, 1]
  ]);
  assert.equal(fw.hasNegativeCycle, false);
  assert.equal(fw.dist[0][3], 6);
  assert.deepEqual(SP.reconstructPath(fw.next, 0, 3), [0, 1, 2, 3]);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const tarjan = require('../assets/js/bridges-articulation-dfs.js');

test('Tarjan bridges and articulation points match component-split verification', () => {
  const edges = [[0, 1], [1, 2], [2, 0], [1, 3], [3, 4]];
  const res = tarjan.analyzeGraph(5, edges);
  assert.deepEqual(res.bridges.sort((a, b) => a - b), [3, 4]);
  assert.deepEqual(res.articulationPoints, [1, 3]);
  const baseComps = tarjan.countComponents(5, edges);
  res.bridges.forEach((bIdx) => {
    assert.ok(tarjan.countComponents(5, edges, bIdx) > baseComps);
  });
});

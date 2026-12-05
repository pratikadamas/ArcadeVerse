const test = require('node:test');
const assert = require('node:assert/strict');
const Tarjan = require('../assets/js/tarjan-scc-lab.js');

test('Tarjan findSCCs partitions directed graph into exact strongly connected components', () => {
  const res = Tarjan.findSCCs(5, [
    [1, 0], [0, 2], [2, 1],
    [0, 3], [3, 4]
  ]);
  const sorted = res.sccs.map((c) => c.join(',')).sort();
  assert.deepEqual(sorted, ['0,1,2', '3', '4']);
});

test('Tarjan findBridgesAndArticulationPoints detects bridges and cut vertices', () => {
  const res = Tarjan.findBridgesAndArticulationPoints(5, [
    [0, 1], [1, 2], [2, 0],
    [1, 3], [3, 4]
  ]);
  assert.deepEqual(res.bridges.sort(), [[1, 3], [3, 4]]);
  assert.deepEqual(res.articulationPoints, [1, 3]);
});

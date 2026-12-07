const test = require('node:test');
const assert = require('node:assert/strict');
const { dinicMaxFlow, pushRelabelMaxFlow } = require('../assets/js/maxflow-dinic-relabel.js');

test('Dinic and Push-Relabel compute identical max flow on CLRS network', () => {
  const edges = [
    [0, 1, 16], [0, 2, 13], [1, 2, 10], [1, 3, 12],
    [2, 1, 4], [2, 4, 14], [3, 2, 9], [3, 5, 20], [4, 3, 7], [4, 5, 4],
  ];
  const d = dinicMaxFlow(6, edges, 0, 5);
  const p = pushRelabelMaxFlow(6, edges, 0, 5);
  assert.equal(d.maxFlow, 23);
  assert.equal(p.maxFlow, 23);
});

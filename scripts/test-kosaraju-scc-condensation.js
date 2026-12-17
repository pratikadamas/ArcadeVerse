const test = require('node:test');
const assert = require('node:assert/strict');
const { kosarajuSCC } = require('../assets/js/kosaraju-scc-condensation.js');

test('Kosaraju partitions vertices into SCCs and produces acyclic topological condensation DAG', () => {
  const edges = [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4], [4, 3]];
  const { components, dagEdges } = kosarajuSCC(5, edges);
  assert.equal(components.length, 2);
  for (const [cu, cv] of dagEdges) {
    assert.ok(cu < cv, `Expected topological condensation order ${cu} < ${cv}`);
  }
});

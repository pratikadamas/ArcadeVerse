const test = require('node:test');
const assert = require('node:assert/strict');
const HLD = require('../assets/js/hld-tree-lab.js');

test('HLD computes exact LCA and pathSum', () => {
  const hld = HLD.buildHLD(6, [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5]], [5, 10, 15, 20, 25, 30]);
  assert.equal(hld.lca(3, 4), 1);
  assert.equal(hld.lca(3, 5), 0);
  assert.equal(hld.pathSum(3, 5), 20 + 10 + 5 + 15 + 30);
});

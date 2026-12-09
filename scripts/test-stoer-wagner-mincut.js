const test = require('node:test');
const assert = require('node:assert/strict');
const { stoerWagnerMinCut } = require('../assets/js/stoer-wagner-mincut.js');

test('Stoer-Wagner finds exact global min-cut on weighted bridge graph', () => {
  // Two triangles connected by a single bridge of weight 2
  const edges = [
    [0, 1, 5], [1, 2, 5], [0, 2, 5],
    [3, 4, 5], [4, 5, 5], [3, 5, 5],
    [2, 3, 2],
  ];
  const res = stoerWagnerMinCut(6, edges);
  assert.equal(res.minCut, 2);
});

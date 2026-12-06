const test = require('node:test');
const assert = require('node:assert/strict');
const HK = require('../assets/js/hopcroft-karp-lab.js');

test('Hopcroft-Karp finds exact maximum cardinality bipartite matching', () => {
  const res = HK.hopcroftKarp(4, 4, [
    [0, 0], [0, 1],
    [1, 0], [1, 2],
    [2, 1], [2, 3],
    [3, 2]
  ]);
  assert.equal(res.size, 4);
});

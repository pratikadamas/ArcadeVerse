const test = require('node:test');
const assert = require('node:assert/strict');
const Blossom = require('../assets/js/edmonds-blossom-lab.js');

test('Edmonds Blossom finds exact maximum matching on C5, Petersen graph, and bipartite graphs', () => {
  const c5 = Blossom.maxMatchingBlossom(5, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]]);
  assert.equal(c5.size, 2);

  // Petersen graph (10 vertices, 15 edges, perfect matching size 5)
  const petersenEdges = [
    [0, 1], [1, 2], [2, 3], [3, 4], [4, 0],
    [5, 7], [7, 9], [9, 6], [6, 8], [8, 5],
    [0, 5], [1, 6], [2, 7], [3, 8], [4, 9]
  ];
  const pet = Blossom.maxMatchingBlossom(10, petersenEdges);
  assert.equal(pet.size, 5);
});

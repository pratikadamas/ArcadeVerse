const test = require('node:test');
const assert = require('node:assert/strict');
const { solveDP, solveBranchAndBound } = require('../assets/js/knapsack-branch-bound.js');

test('Knapsack Branch-and-Bound matches exact DP optimal value and prunes subtrees', () => {
  const items = [
    { weight: 12, value: 40 },
    { weight: 22, value: 90 },
    { weight: 15, value: 55 },
    { weight: 30, value: 110 },
    { weight: 8, value: 35 }
  ];
  const dp = solveDP(items, 50);
  const bnb = solveBranchAndBound(items, 50);
  assert.equal(bnb.bestValue, dp);
  assert.ok(bnb.pruned > 0);
});

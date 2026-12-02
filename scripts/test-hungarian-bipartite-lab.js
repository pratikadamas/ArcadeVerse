'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { solveHungarian } = require('../assets/js/hungarian-bipartite-lab.js');

function bruteForceMinCost(mat) {
  const n = mat.length;
  const used = new Array(n).fill(false);
  let best = Infinity;
  function dfs(r, sum) {
    if (r === n) { best = Math.min(best, sum); return; }
    for (let c = 0; c < n; c++) {
      if (!used[c]) { used[c] = true; dfs(r + 1, sum + mat[r][c]); used[c] = false; }
    }
  }
  dfs(0, 0);
  return best;
}

describe('solveHungarian — exact global minimum parity', () => {
  it('matches brute-force oracle on 3x3..6x6 random matrices', () => {
    let seed = 42;
    const rand = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed % 50; };
    for (let n = 3; n <= 6; n++) {
      const mat = Array.from({ length: n }, () => Array.from({ length: n }, rand));
      const res = solveHungarian(mat);
      assert.strictEqual(res.totalCost, bruteForceMinCost(mat));
      assert.strictEqual(new Set(res.assignment).size, n);
    }
  });
});

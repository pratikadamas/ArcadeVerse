/**
 * hungarian-bipartite-lab.js
 * Complete O(N^3) Hungarian Algorithm (Kuhn-Munkres) for minimum-cost
 * bipartite assignment on N x N cost matrices.
 * Pure Vanilla JS / Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

/**
 * Solve N x N minimum-cost assignment using O(N^3) Jonker-Volgenant / Kuhn-Munkres potential method.
 * @param {number[][]} costMatrix
 * @returns {{ assignment: number[], totalCost: number }}
 */
function solveHungarian(costMatrix) {
  const n = costMatrix.length;
  const u = new Float64Array(n + 1);
  const v = new Float64Array(n + 1);
  const p = new Int32Array(n + 1);
  const way = new Int32Array(n + 1);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(n + 1).fill(Infinity);
    const used = new Uint8Array(n + 1);

    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (!used[j]) {
          const cur = costMatrix[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }

  const assignment = new Array(n).fill(-1);
  for (let j = 1; j <= n; j++) {
    if (p[j] > 0) assignment[p[j] - 1] = j - 1;
  }
  let totalCost = 0;
  for (let i = 0; i < n; i++) totalCost += costMatrix[i][assignment[i]];
  return { assignment, totalCost };
}

class HungarianBipartiteLab {
  constructor(containerId = 'hungarian-bipartite-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { solveHungarian, HungarianBipartiteLab };
}
if (typeof window !== 'undefined') {
  window.solveHungarian = solveHungarian;
  window.HungarianBipartiteLab = HungarianBipartiteLab;
}

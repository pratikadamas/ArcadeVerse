/* ============================================================================
 * ArcadeVerse — Markov Web-Graph PageRank Power Iteration & Eigen-Solver
 * Pure Vanilla JS/DOM/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PagerankEigenVisualizer = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function stepPageRank(adj, ranks, damping = 0.85) {
    const n = adj.length;
    const next = new Float64Array(n).fill((1 - damping) / n);
    let danglingMass = 0;

    for (let i = 0; i < n; i++) {
      if (adj[i].length === 0) {
        danglingMass += ranks[i];
      } else {
        const share = (damping * ranks[i]) / adj[i].length;
        for (const dst of adj[i]) next[dst] += share;
      }
    }

    const danglingShare = (damping * danglingMass) / n;
    let l1Diff = 0;
    for (let i = 0; i < n; i++) {
      next[i] += danglingShare;
      l1Diff += Math.abs(next[i] - ranks[i]);
    }
    return { next, l1Diff };
  }

  function solvePageRank(adj, damping = 0.85, tol = 1e-7, maxIter = 100) {
    const n = adj.length;
    let ranks = new Float64Array(n).fill(1 / n);
    let iterations = 0;
    let l1Diff = Infinity;
    while (iterations < maxIter && l1Diff > tol) {
      const res = stepPageRank(adj, ranks, damping);
      ranks = res.next;
      l1Diff = res.l1Diff;
      iterations++;
    }
    return { ranks, iterations, l1Diff };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('PagerankEigenVisualizer: container not found');

    el.classList.add('av-pagerank-lab');
    el.innerHTML = `<pre class="av-pagerank-output"></pre>`;
    const adj = [[1, 2], [2], [0], []];
    const res = solvePageRank(adj, 0.85, 1e-7, 100);
    el.querySelector('.av-pagerank-output').textContent =
      `Converged in ${res.iterations} iters (L1=${res.l1Diff.toExponential(2)})\nRanks: ${Array.from(res.ranks).map((r) => r.toFixed(4)).join(', ')}`;
    return res;
  }

  return { stepPageRank, solvePageRank, mount };
});

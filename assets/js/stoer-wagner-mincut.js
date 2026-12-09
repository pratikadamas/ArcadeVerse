/**
 * Stoer-Wagner Global Min-Cut Graph Contraction Lab (#2701)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.StoerWagnerMinCut = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function stoerWagnerMinCut(n, edges) {
    const w = Array.from({ length: n }, () => new Float64Array(n));
    for (const [u, v, wt] of edges) {
      w[u][v] += wt;
      w[v][u] += wt;
    }
    const active = Array.from({ length: n }, (_, i) => i);
    let bestCut = Infinity;
    const phases = [];

    while (active.length > 1) {
      const added = new Set();
      const weight = new Float64Array(n);
      let prev = -1, last = -1;

      for (let step = 0; step < active.length; step++) {
        let best = -1;
        for (const u of active) {
          if (!added.has(u) && (best === -1 || weight[u] > weight[best])) {
            best = u;
          }
        }
        added.add(best);
        prev = last;
        last = best;
        for (const u of active) {
          if (!added.has(u)) weight[u] += w[best][u];
        }
      }

      phases.push({ s: prev, t: last, cutOfPhase: weight[last] });
      if (weight[last] < bestCut) bestCut = weight[last];

      // Contract last into prev
      for (const u of active) {
        if (u !== last && u !== prev) {
          w[prev][u] += w[last][u];
          w[u][prev] = w[prev][u];
        }
      }
      active.splice(active.indexOf(last), 1);
    }

    return { minCut: bestCut, phases };
  }

  function mountStoerWagnerLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const res = stoerWagnerMinCut(4, [[0, 1, 3], [1, 2, 1], [2, 3, 4], [0, 3, 2], [0, 2, 2]]);
    container.innerHTML = `<div class="swm-lab"><h2>Stoer-Wagner Global Min-Cut</h2><p>Global Min-Cut Weight: ${res.minCut} (${res.phases.length} phases)</p></div>`;
    return res;
  }

  return { stoerWagnerMinCut, mountStoerWagnerLab };
}));

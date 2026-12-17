/* ============================================================================
 * ArcadeVerse — Implication Graph 2-SAT Solver & Tarjan SCC Debugger
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTwoSatImplication = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  /**
   * Solve 2-SAT over numVars variables (0..numVars-1).
   * clauses: array of [a, b] where literal x > 0 means var (x-1)=true, x < 0 means var (-x-1)=false.
   */
  function solve2SAT(numVars, clauses) {
    const N = numVars * 2;
    const adj = Array.from({ length: N }, () => []);
    const litToIdx = (lit) => (lit > 0 ? (lit - 1) * 2 : (-lit - 1) * 2 + 1);

    for (const [a, b] of clauses) {
      const ia = litToIdx(a);
      const ib = litToIdx(b);
      adj[ia ^ 1].push(ib);
      adj[ib ^ 1].push(ia);
    }

    let timer = 0;
    const disc = new Int32Array(N).fill(-1);
    const low = new Int32Array(N);
    const onStack = new Uint8Array(N);
    const stack = [];
    const comp = new Int32Array(N).fill(-1);
    let compCount = 0;

    function tarjan(u) {
      disc[u] = low[u] = timer++;
      stack.push(u);
      onStack[u] = 1;
      for (const v of adj[u]) {
        if (disc[v] === -1) {
          tarjan(v);
          low[u] = Math.min(low[u], low[v]);
        } else if (onStack[v]) {
          low[u] = Math.min(low[u], disc[v]);
        }
      }
      if (low[u] === disc[u]) {
        while (true) {
          const w = stack.pop();
          onStack[w] = 0;
          comp[w] = compCount;
          if (w === u) break;
        }
        compCount++;
      }
    }

    for (let i = 0; i < N; i++) if (disc[i] === -1) tarjan(i);

    const assignment = new Array(numVars).fill(false);
    for (let i = 0; i < numVars; i++) {
      if (comp[2 * i] === comp[2 * i + 1]) {
        return { satisfiable: false, assignment: null, comp };
      }
      assignment[i] = comp[2 * i] < comp[2 * i + 1];
    }
    return { satisfiable: true, assignment, comp };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadeTwoSatImplication: container not found');
    el.classList.add('av-twosat-lab');
    el.innerHTML = `<pre class="av-twosat-output">2-SAT Implication Graph &amp; Tarjan SCC Solver Ready</pre>`;
    return { solve2SAT };
  }

  return { solve2SAT, mount };
});

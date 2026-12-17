/* ============================================================================
 * ArcadeVerse — Kosaraju Two-Pass DFS SCC & Condensation DAG Lab
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKosarajuSccCondensation = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function kosarajuSCC(n, edges) {
    const adj = Array.from({ length: n }, () => []);
    const rev = Array.from({ length: n }, () => []);
    for (const [u, v] of edges) {
      adj[u].push(v);
      rev[v].push(u);
    }

    const visited = new Uint8Array(n);
    const order = [];
    function dfs1(u) {
      visited[u] = 1;
      for (const v of adj[u]) if (!visited[v]) dfs1(v);
      order.push(u);
    }
    for (let i = 0; i < n; i++) if (!visited[i]) dfs1(i);

    const compOf = new Int32Array(n).fill(-1);
    const components = [];
    function dfs2(u, cid) {
      compOf[u] = cid;
      components[cid].push(u);
      for (const v of rev[u]) if (compOf[v] === -1) dfs2(v, cid);
    }

    for (let i = order.length - 1; i >= 0; i--) {
      const u = order[i];
      if (compOf[u] === -1) {
        const cid = components.length;
        components.push([]);
        dfs2(u, cid);
      }
    }

    const dagEdges = [];
    const seen = new Set();
    for (const [u, v] of edges) {
      const cu = compOf[u];
      const cv = compOf[v];
      if (cu !== cv) {
        const key = `${cu}->${cv}`;
        if (!seen.has(key)) {
          seen.add(key);
          dagEdges.push([cu, cv]);
        }
      }
    }

    return { components, compOf, dagEdges };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadeKosarajuSccCondensation: container not found');
    el.classList.add('av-kosaraju-lab');
    el.innerHTML = `<pre class="av-kosaraju-output">Kosaraju Two-Pass DFS SCC &amp; Condensation DAG Ready</pre>`;
    return { kosarajuSCC };
  }

  return { kosarajuSCC, mount };
});

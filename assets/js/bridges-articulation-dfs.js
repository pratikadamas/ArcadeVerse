(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BridgesArticulationDfs = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function analyzeGraph(n, edges) {
    const adj = Array.from({ length: n }, () => []);
    edges.forEach(([u, v], idx) => {
      adj[u].push({ to: v, idx });
      adj[v].push({ to: u, idx });
    });

    const tin = new Int32Array(n).fill(-1);
    const low = new Int32Array(n).fill(-1);
    const bridges = [];
    const artPoints = new Set();
    let timer = 0;

    function dfs(u, parentEdge) {
      tin[u] = low[u] = timer++;
      let children = 0;
      for (const { to, idx } of adj[u]) {
        if (idx === parentEdge) continue;
        if (tin[to] !== -1) {
          low[u] = Math.min(low[u], tin[to]);
        } else {
          children++;
          dfs(to, idx);
          low[u] = Math.min(low[u], low[to]);
          if (low[to] > tin[u]) bridges.push(idx);
          if (parentEdge !== -1 && low[to] >= tin[u]) artPoints.add(u);
        }
      }
      if (parentEdge === -1 && children > 1) artPoints.add(u);
    }

    for (let i = 0; i < n; i++) {
      if (tin[i] === -1) dfs(i, -1);
    }
    return { bridges, articulationPoints: Array.from(artPoints).sort((a, b) => a - b) };
  }

  function countComponents(n, edges, skipEdgeIdx = -1) {
    const adj = Array.from({ length: n }, () => []);
    edges.forEach(([u, v], idx) => {
      if (idx === skipEdgeIdx) return;
      adj[u].push(v);
      adj[v].push(u);
    });
    const vis = new Uint8Array(n);
    let comps = 0;
    for (let i = 0; i < n; i++) {
      if (vis[i]) continue;
      comps++;
      const q = [i];
      vis[i] = 1;
      while (q.length) {
        const u = q.pop();
        for (const v of adj[u]) {
          if (!vis[v]) { vis[v] = 1; q.push(v); }
        }
      }
    }
    return comps;
  }

  return { analyzeGraph, countComponents };
}));

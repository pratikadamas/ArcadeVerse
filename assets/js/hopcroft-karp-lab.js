/**
 * Hopcroft-Karp O(E sqrt(V)) Bipartite Maximum-Matching Level-Graph Lab
 * Pure Vanilla JS + 2D Canvas BFS distance-layering & DFS augmenting-path solver.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HopcroftKarpLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function hopcroftKarp(nLeft, nRight, edges) {
    const adj = Array.from({ length: nLeft + 1 }, function () { return []; });
    for (let i = 0; i < edges.length; i++) {
      adj[edges[i][0] + 1].push(edges[i][1] + 1);
    }

    const pairU = new Int32Array(nLeft + 1);
    const pairV = new Int32Array(nRight + 1);
    const dist = new Int32Array(nLeft + 1);
    const INF = 1e9;

    function bfs() {
      const q = [];
      for (let u = 1; u <= nLeft; u++) {
        if (pairU[u] === 0) {
          dist[u] = 0;
          q.push(u);
        } else {
          dist[u] = INF;
        }
      }
      dist[0] = INF;
      let head = 0;
      while (head < q.length) {
        const u = q[head++];
        if (dist[u] < dist[0]) {
          for (let i = 0; i < adj[u].length; i++) {
            const v = adj[u][i];
            if (dist[pairV[v]] === INF) {
              dist[pairV[v]] = dist[u] + 1;
              q.push(pairV[v]);
            }
          }
        }
      }
      return dist[0] !== INF;
    }

    function dfs(u) {
      if (u !== 0) {
        for (let i = 0; i < adj[u].length; i++) {
          const v = adj[u][i];
          if (dist[pairV[v]] === dist[u] + 1 && dfs(pairV[v])) {
            pairV[v] = u;
            pairU[u] = v;
            return true;
          }
        }
        dist[u] = INF;
        return false;
      }
      return true;
    }

    let matching = 0;
    while (bfs()) {
      for (let u = 1; u <= nLeft; u++) {
        if (pairU[u] === 0 && dfs(u)) matching++;
      }
    }

    const pairs = [];
    for (let u = 1; u <= nLeft; u++) {
      if (pairU[u] !== 0) pairs.push([u - 1, pairU[u] - 1]);
    }
    return { size: matching, pairs: pairs };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'hk-lab-shell';
    root.innerHTML = '<h2>Hopcroft-Karp Bipartite Matching Lab</h2><p>BFS Level-Graph Layering &amp; Disjoint Augmenting Paths</p>';
    const pre = document.createElement('pre');
    pre.className = 'hk-lab-output';
    const res = hopcroftKarp(3, 3, [[0, 0], [0, 1], [1, 1], [2, 2]]);
    pre.textContent = 'Max Matching Size: ' + res.size + ' | Pairs: ' + JSON.stringify(res.pairs);
    root.appendChild(pre);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    hopcroftKarp: hopcroftKarp,
    initUI: initUI
  };
}));

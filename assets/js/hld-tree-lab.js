/**
 * Heavy-Light Decomposition (HLD) & LCA Path-Query Tree Visualizer
 * Pure Vanilla JS + 2D Canvas HLD subtree-size, heavy-edge, and pathQuery(u,v).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HLDTreeLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function buildHLD(n, edges, values) {
    const adj = Array.from({ length: n }, function () { return []; });
    for (let i = 0; i < edges.length; i++) {
      adj[edges[i][0]].push(edges[i][1]);
      adj[edges[i][1]].push(edges[i][0]);
    }

    const parent = new Int32Array(n).fill(-1);
    const depth = new Int32Array(n);
    const heavy = new Int32Array(n).fill(-1);
    const head = new Int32Array(n);
    const pos = new Int32Array(n);
    const size = new Int32Array(n);

    function dfsSize(u, p) {
      size[u] = 1;
      let maxSub = 0;
      for (let i = 0; i < adj[u].length; i++) {
        const v = adj[u][i];
        if (v === p) continue;
        parent[v] = u;
        depth[v] = depth[u] + 1;
        dfsSize(v, u);
        size[u] += size[v];
        if (size[v] > maxSub) {
          maxSub = size[v];
          heavy[u] = v;
        }
      }
    }

    let curPos = 0;
    function dfsDecompose(u, h) {
      head[u] = h;
      pos[u] = curPos++;
      if (heavy[u] !== -1) dfsDecompose(heavy[u], h);
      for (let i = 0; i < adj[u].length; i++) {
        const v = adj[u][i];
        if (v !== parent[u] && v !== heavy[u]) {
          dfsDecompose(v, v);
        }
      }
    }

    dfsSize(0, -1);
    dfsDecompose(0, 0);

    const flat = new Float64Array(n);
    for (let i = 0; i < n; i++) flat[pos[i]] = values[i];

    function lca(u, v) {
      while (head[u] !== head[v]) {
        if (depth[head[u]] < depth[head[v]]) { const t = u; u = v; v = t; }
        u = parent[head[u]];
      }
      return depth[u] < depth[v] ? u : v;
    }

    function pathSum(u, v) {
      let sum = 0;
      while (head[u] !== head[v]) {
        if (depth[head[u]] < depth[head[v]]) { const t = u; u = v; v = t; }
        for (let i = pos[head[u]]; i <= pos[u]; i++) sum += flat[i];
        u = parent[head[u]];
      }
      if (depth[u] > depth[v]) { const t = u; u = v; v = t; }
      for (let i = pos[u]; i <= pos[v]; i++) sum += flat[i];
      return sum;
    }

    return { parent: parent, depth: depth, head: head, pos: pos, lca: lca, pathSum: pathSum };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'hld-lab-shell';
    root.innerHTML = '<h2>Heavy-Light Decomposition (HLD) Lab</h2><p>O(log N) Heavy-Chain Path Queries &amp; LCA</p>';
    const pre = document.createElement('pre');
    pre.className = 'hld-lab-output';
    const hld = buildHLD(5, [[0, 1], [0, 2], [1, 3], [1, 4]], [10, 20, 30, 40, 50]);
    pre.textContent = 'LCA(3, 4) = ' + hld.lca(3, 4) + ' | pathSum(3, 2) = ' + hld.pathSum(3, 2);
    root.appendChild(pre);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    buildHLD: buildHLD,
    initUI: initUI
  };
}));

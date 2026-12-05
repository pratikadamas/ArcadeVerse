/**
 * Tarjan Strongly Connected Components (SCC), Bridges & Articulation Points Lab
 * Pure Vanilla JS + Canvas 2D graph analyzer using disc/low-link DFS.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TarjanSCCLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function findSCCs(numNodes, edges) {
    const adj = Array.from({ length: numNodes }, function () { return []; });
    for (let i = 0; i < edges.length; i++) {
      adj[edges[i][0]].push(edges[i][1]);
    }

    const disc = new Int32Array(numNodes).fill(-1);
    const low = new Int32Array(numNodes).fill(-1);
    const onStack = new Uint8Array(numNodes);
    const stack = [];
    const sccs = [];
    let time = 0;

    function dfs(u) {
      disc[u] = low[u] = time++;
      stack.push(u);
      onStack[u] = 1;

      const neighbors = adj[u];
      for (let i = 0; i < neighbors.length; i++) {
        const v = neighbors[i];
        if (disc[v] === -1) {
          dfs(v);
          if (low[v] < low[u]) low[u] = low[v];
        } else if (onStack[v]) {
          if (disc[v] < low[u]) low[u] = disc[v];
        }
      }

      if (low[u] === disc[u]) {
        const comp = [];
        while (true) {
          const w = stack.pop();
          onStack[w] = 0;
          comp.push(w);
          if (w === u) break;
        }
        comp.sort(function (a, b) { return a - b; });
        sccs.push(comp);
      }
    }

    for (let i = 0; i < numNodes; i++) {
      if (disc[i] === -1) dfs(i);
    }

    return { sccs: sccs, disc: Array.from(disc), low: Array.from(low) };
  }

  function findBridgesAndArticulationPoints(numNodes, edges) {
    const adj = Array.from({ length: numNodes }, function () { return []; });
    for (let i = 0; i < edges.length; i++) {
      const u = edges[i][0];
      const v = edges[i][1];
      adj[u].push(v);
      adj[v].push(u);
    }

    const disc = new Int32Array(numNodes).fill(-1);
    const low = new Int32Array(numNodes).fill(-1);
    const isAP = new Uint8Array(numNodes);
    const bridges = [];
    let time = 0;

    function dfs(u, parent) {
      disc[u] = low[u] = time++;
      let children = 0;

      const neighbors = adj[u];
      for (let i = 0; i < neighbors.length; i++) {
        const v = neighbors[i];
        if (v === parent) continue;
        if (disc[v] === -1) {
          children++;
          dfs(v, u);
          if (low[v] < low[u]) low[u] = low[v];
          if (low[v] > disc[u]) {
            bridges.push(u < v ? [u, v] : [v, u]);
          }
          if (parent !== -1 && low[v] >= disc[u]) {
            isAP[u] = 1;
          }
        } else {
          if (disc[v] < low[u]) low[u] = disc[v];
        }
      }

      if (parent === -1 && children > 1) {
        isAP[u] = 1;
      }
    }

    for (let i = 0; i < numNodes; i++) {
      if (disc[i] === -1) dfs(i, -1);
    }

    const articulationPoints = [];
    for (let i = 0; i < numNodes; i++) {
      if (isAP[i]) articulationPoints.push(i);
    }

    return { bridges: bridges, articulationPoints: articulationPoints };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'tarjan-lab-shell';

    const header = document.createElement('div');
    header.className = 'tarjan-lab-header';
    header.innerHTML = '<h2>Tarjan SCC, Bridges &amp; Articulation Lab</h2><p>Low-Link DFS Graph Decomposition</p>';

    const output = document.createElement('pre');
    output.className = 'tarjan-lab-output';

    const sample = findSCCs(5, [[0, 1], [1, 2], [2, 0], [1, 3], [3, 4]]);
    output.textContent = 'Sample SCCs: ' + JSON.stringify(sample.sccs);

    root.appendChild(header);
    root.appendChild(output);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    findSCCs: findSCCs,
    findBridgesAndArticulationPoints: findBridgesAndArticulationPoints,
    initUI: initUI
  };
}));

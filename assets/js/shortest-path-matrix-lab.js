/**
 * Bellman-Ford Negative-Cycle & Floyd-Warshall All-Pairs Shortest Path Matrix Lab
 * Pure Vanilla JS implementation of Bellman-Ford with negative-cycle detection
 * and Floyd-Warshall all-pairs distance matrix with path reconstruction.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ShortestPathMatrixLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function bellmanFord(numNodes, edges, source) {
    const dist = new Array(numNodes).fill(Infinity);
    const parent = new Array(numNodes).fill(-1);
    dist[source] = 0;

    for (let i = 0; i < numNodes - 1; i++) {
      let updated = false;
      for (let e = 0; e < edges.length; e++) {
        const u = edges[e][0];
        const v = edges[e][1];
        const w = edges[e][2];
        if (dist[u] !== Infinity && dist[u] + w < dist[v]) {
          dist[v] = dist[u] + w;
          parent[v] = u;
          updated = true;
        }
      }
      if (!updated) break;
    }

    let hasNegativeCycle = false;
    for (let e = 0; e < edges.length; e++) {
      const u = edges[e][0];
      const v = edges[e][1];
      const w = edges[e][2];
      if (dist[u] !== Infinity && dist[u] + w < dist[v]) {
        hasNegativeCycle = true;
        break;
      }
    }

    return {
      dist: dist,
      parent: parent,
      hasNegativeCycle: hasNegativeCycle
    };
  }

  function floydWarshall(numNodes, edges) {
    const dist = Array.from({ length: numNodes }, function (_, i) {
      const row = new Array(numNodes).fill(Infinity);
      row[i] = 0;
      return row;
    });
    const next = Array.from({ length: numNodes }, function () {
      return new Array(numNodes).fill(-1);
    });

    for (let e = 0; e < edges.length; e++) {
      const u = edges[e][0];
      const v = edges[e][1];
      const w = edges[e][2];
      if (w < dist[u][v]) {
        dist[u][v] = w;
        next[u][v] = v;
      }
    }

    for (let k = 0; k < numNodes; k++) {
      for (let i = 0; i < numNodes; i++) {
        if (dist[i][k] === Infinity) continue;
        for (let j = 0; j < numNodes; j++) {
          if (dist[k][j] === Infinity) continue;
          const throughK = dist[i][k] + dist[k][j];
          if (throughK < dist[i][j]) {
            dist[i][j] = throughK;
            next[i][j] = next[i][k];
          }
        }
      }
    }

    let hasNegativeCycle = false;
    for (let i = 0; i < numNodes; i++) {
      if (dist[i][i] < 0) {
        hasNegativeCycle = true;
        break;
      }
    }

    return {
      dist: dist,
      next: next,
      hasNegativeCycle: hasNegativeCycle
    };
  }

  function reconstructPath(nextMatrix, u, v) {
    if (nextMatrix[u][v] === -1) return [];
    const path = [u];
    let curr = u;
    let guard = nextMatrix.length + 2;
    while (curr !== v && guard-- > 0) {
      curr = nextMatrix[curr][v];
      if (curr === -1) return [];
      path.push(curr);
    }
    return path;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'sp-matrix-lab-shell';

    const header = document.createElement('div');
    header.className = 'sp-matrix-lab-header';
    header.innerHTML = '<h2>Bellman-Ford &amp; Floyd-Warshall Matrix Lab</h2><p>Negative-Cycle Detection &amp; All-Pairs Shortest Paths</p>';

    const output = document.createElement('pre');
    output.className = 'sp-matrix-lab-output';

    const sampleEdges = [
      [0, 1, 4], [0, 2, 2], [2, 1, 1], [1, 3, 5], [2, 3, 8], [3, 4, -3]
    ];
    const fw = floydWarshall(5, sampleEdges);
    output.textContent = 'Sample Floyd-Warshall Matrix:\n' +
      fw.dist.map(function (r) { return r.map(function (v) { return v === Infinity ? 'INF' : String(v); }).join('\t'); }).join('\n');

    root.appendChild(header);
    root.appendChild(output);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    bellmanFord: bellmanFord,
    floydWarshall: floydWarshall,
    reconstructPath: reconstructPath,
    initUI: initUI
  };
}));

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeFifoPreflowRelabel = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function solvePushRelabel(numNodes, edges, source, sink, opts) {
    if (!Number.isInteger(numNodes) || numNodes <= 0) {
      throw new RangeError('numNodes must be a positive integer');
    }
    if (source < 0 || source >= numNodes || sink < 0 || sink >= numNodes) {
      throw new RangeError('source and sink must be valid node indices');
    }
    if (source === sink || !Array.isArray(edges) || edges.length === 0) {
      return { maxFlow: 0, excess: new Array(numNodes).fill(0), relabelCount: 0, pushCount: 0, gapPrunes: 0 };
    }

    var options = opts || {};
    var useGap = options.useGap !== false;

    var adj = Array.from({ length: numNodes }, function () { return []; });
    for (var i = 0; i < edges.length; i++) {
      var e = edges[i];
      if (!e || e.u < 0 || e.u >= numNodes || e.v < 0 || e.v >= numNodes) continue;
      var cap = Math.max(0, Math.floor(Number(e.cap) || 0));
      if (cap === 0) continue;
      var fwd = { to: e.v, rev: adj[e.v].length, cap: cap };
      var bwd = { to: e.u, rev: adj[e.u].length, cap: 0 };
      adj[e.u].push(fwd);
      adj[e.v].push(bwd);
    }

    var height = new Int32Array(numNodes);
    var excess = new Float64Array(numNodes);
    var count = new Int32Array(numNodes * 2 + 2);
    var inQueue = new Uint8Array(numNodes);
    var queue = [];

    height[source] = numNodes;
    count[0] = numNodes - 1;
    count[numNodes] = 1;

    function enqueue(v) {
      if (v !== source && v !== sink && !inQueue[v] && excess[v] > 0) {
        inQueue[v] = 1;
        queue.push(v);
      }
    }

    var relabelCount = 0;
    var pushCount = 0;
    var gapPrunes = 0;

    // Saturate outgoing edges from source
    for (var s = 0; s < adj[source].length; s++) {
      var se = adj[source][s];
      if (se.cap > 0) {
        var f = se.cap;
        se.cap = 0;
        adj[se.to][se.rev].cap += f;
        excess[se.to] += f;
        excess[source] -= f;
        enqueue(se.to);
      }
    }

    function push(u, edge) {
      var amt = Math.min(excess[u], edge.cap);
      if (amt <= 0) return;
      edge.cap -= amt;
      adj[edge.to][edge.rev].cap += amt;
      excess[u] -= amt;
      excess[edge.to] += amt;
      pushCount++;
      enqueue(edge.to);
    }

    function gap(k) {
      for (var v = 0; v < numNodes; v++) {
        if (v !== source && v !== sink && height[v] > k && height[v] < numNodes) {
          count[height[v]]--;
          height[v] = Math.max(height[v], numNodes + 1);
          count[height[v]]++;
          gapPrunes++;
        }
      }
    }

    function relabel(u) {
      var oldH = height[u];
      var minH = Infinity;
      for (var i = 0; i < adj[u].length; i++) {
        var edge = adj[u][i];
        if (edge.cap > 0 && height[edge.to] < minH) {
          minH = height[edge.to];
        }
      }
      if (!Number.isFinite(minH)) return;
      count[oldH]--;
      height[u] = minH + 1;
      count[height[u]]++;
      relabelCount++;
      if (useGap && count[oldH] === 0 && oldH < numNodes) {
        gap(oldH);
      }
    }

    var ptr = new Int32Array(numNodes);
    while (queue.length > 0) {
      var u = queue.shift();
      inQueue[u] = 0;

      while (excess[u] > 0) {
        if (ptr[u] < adj[u].length) {
          var edge = adj[u][ptr[u]];
          if (edge.cap > 0 && height[u] === height[edge.to] + 1) {
            push(u, edge);
          } else {
            ptr[u]++;
          }
        } else {
          relabel(u);
          ptr[u] = 0;
        }
      }
    }

    return {
      maxFlow: excess[sink],
      excess: Array.from(excess),
      relabelCount: relabelCount,
      pushCount: pushCount,
      gapPrunes: gapPrunes
    };
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    var sampleEdges = [
      { u: 0, v: 1, cap: 16 },
      { u: 0, v: 2, cap: 13 },
      { u: 1, v: 2, cap: 10 },
      { u: 1, v: 3, cap: 12 },
      { u: 2, v: 1, cap: 4 },
      { u: 2, v: 4, cap: 14 },
      { u: 3, v: 2, cap: 9 },
      { u: 3, v: 5, cap: 20 },
      { u: 4, v: 3, cap: 7 },
      { u: 4, v: 5, cap: 4 }
    ];
    var withGap = solvePushRelabel(6, sampleEdges, 0, 5, { useGap: true });
    var noGap = solvePushRelabel(6, sampleEdges, 0, 5, { useGap: false });

    container.innerHTML =
      '<div class="fpr-panel" role="region" aria-label="Push-Relabel FIFO Max-Flow Solver">' +
      '  <h3>Push-Relabel FIFO &amp; Gap-Heuristic Max-Flow</h3>' +
      '  <div class="fpr-stats">Max Flow: <strong>' + withGap.maxFlow + '</strong> | Relabels (Gap): <strong>' + withGap.relabelCount + '</strong> vs (No Gap): <strong>' + noGap.relabelCount + '</strong></div>' +
      '</div>';
    return { withGap: withGap, noGap: noGap };
  }

  return {
    solvePushRelabel: solvePushRelabel,
    mount: mount
  };
});

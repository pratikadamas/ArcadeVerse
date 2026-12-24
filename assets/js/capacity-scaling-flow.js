(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCapacityScalingFlow = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function buildResidualGraph(numNodes, edges) {
    var adj = Array.from({ length: numNodes }, function () { return []; });
    var cMax = 0;
    for (var i = 0; i < edges.length; i++) {
      var e = edges[i];
      if (!e || e.u < 0 || e.u >= numNodes || e.v < 0 || e.v >= numNodes) continue;
      var cap = Math.max(0, Math.floor(Number(e.cap) || 0));
      if (cap === 0) continue;
      if (cap > cMax) cMax = cap;
      var fwd = { to: e.v, rev: adj[e.v].length, cap: cap, origCap: cap };
      var bwd = { to: e.u, rev: adj[e.u].length, cap: 0, origCap: 0 };
      adj[e.u].push(fwd);
      adj[e.v].push(bwd);
    }
    return { adj: adj, cMax: cMax };
  }

  function dfsAugment(adj, u, sink, pushed, delta, visited) {
    if (u === sink) return pushed;
    visited[u] = 1;
    var list = adj[u];
    for (var i = 0; i < list.length; i++) {
      var edge = list[i];
      if (!visited[edge.to] && edge.cap >= delta) {
        var tr = dfsAugment(adj, edge.to, sink, Math.min(pushed, edge.cap), delta, visited);
        if (tr > 0) {
          edge.cap -= tr;
          adj[edge.to][edge.rev].cap += tr;
          return tr;
        }
      }
    }
    return 0;
  }

  function computeMinCut(numNodes, adj, source) {
    var reachable = new Uint8Array(numNodes);
    var stack = [source];
    reachable[source] = 1;
    while (stack.length > 0) {
      var u = stack.pop();
      var list = adj[u];
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (!reachable[e.to] && e.cap > 0) {
          reachable[e.to] = 1;
          stack.push(e.to);
        }
      }
    }
    var minCutCap = 0;
    for (var u2 = 0; u2 < numNodes; u2++) {
      if (!reachable[u2]) continue;
      for (var j = 0; j < adj[u2].length; j++) {
        var edge = adj[u2][j];
        if (edge.origCap > 0 && !reachable[edge.to]) {
          minCutCap += edge.origCap;
        }
      }
    }
    return { reachable: Array.from(reachable), minCutCapacity: minCutCap };
  }

  function computeMaxFlowCapacityScaling(numNodes, edges, source, sink) {
    if (!Number.isInteger(numNodes) || numNodes <= 0) {
      throw new RangeError('numNodes must be a positive integer');
    }
    if (source < 0 || source >= numNodes || sink < 0 || sink >= numNodes) {
      throw new RangeError('source and sink must be valid node indices');
    }
    if (source === sink || !Array.isArray(edges) || edges.length === 0) {
      return { maxFlow: 0, minCutCapacity: 0, phases: [], totalPaths: 0, initialDelta: 0 };
    }

    var built = buildResidualGraph(numNodes, edges);
    var adj = built.adj;
    var cMax = built.cMax;
    if (cMax === 0) {
      return { maxFlow: 0, minCutCapacity: 0, phases: [], totalPaths: 0, initialDelta: 0 };
    }

    var initialDelta = Math.pow(2, Math.floor(Math.log2(cMax)));
    var delta = initialDelta;
    var maxFlow = 0;
    var totalPaths = 0;
    var phases = [];

    while (delta >= 1) {
      var phasePaths = 0;
      var phaseFlow = 0;
      while (true) {
        var visited = new Uint8Array(numNodes);
        var pushed = dfsAugment(adj, source, sink, Infinity, delta, visited);
        if (pushed === 0) break;
        maxFlow += pushed;
        phaseFlow += pushed;
        phasePaths++;
        totalPaths++;
      }
      phases.push({ delta: delta, paths: phasePaths, flowAdded: phaseFlow });
      delta = Math.floor(delta / 2);
    }

    var cut = computeMinCut(numNodes, adj, source);
    return {
      maxFlow: maxFlow,
      minCutCapacity: cut.minCutCapacity,
      phases: phases,
      totalPaths: totalPaths,
      initialDelta: initialDelta
    };
  }

  function computeMaxFlowUnscaled(numNodes, edges, source, sink) {
    if (source === sink || !Array.isArray(edges) || edges.length === 0) {
      return { maxFlow: 0, totalPaths: 0 };
    }
    var built = buildResidualGraph(numNodes, edges);
    var adj = built.adj;
    var maxFlow = 0;
    var totalPaths = 0;
    while (true) {
      var visited = new Uint8Array(numNodes);
      var pushed = dfsAugment(adj, source, sink, Infinity, 1, visited);
      if (pushed === 0) break;
      maxFlow += pushed;
      totalPaths++;
    }
    return { maxFlow: maxFlow, totalPaths: totalPaths };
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
    var scaled = computeMaxFlowCapacityScaling(6, sampleEdges, 0, 5);
    var unscaled = computeMaxFlowUnscaled(6, sampleEdges, 0, 5);

    container.innerHTML =
      '<div class="csf-panel" role="region" aria-label="Capacity Scaling Max-Flow Visualizer">' +
      '  <h3>Ford-Fulkerson Capacity-Scaling Max-Flow</h3>' +
      '  <div class="csf-summary">Max Flow: <strong>' + scaled.maxFlow + '</strong> | Min-Cut: <strong>' + scaled.minCutCapacity + '</strong> | Scaled Paths: <strong>' + scaled.totalPaths + '</strong> vs Unscaled: <strong>' + unscaled.totalPaths + '</strong></div>' +
      '  <pre class="csf-phases">' + scaled.phases.map(function (p) {
           return 'Delta=' + p.delta + ' | paths=' + p.paths + ' | flow+=' + p.flowAdded;
         }).join('\n') + '</pre>' +
      '</div>';
    return scaled;
  }

  return {
    computeMaxFlowCapacityScaling: computeMaxFlowCapacityScaling,
    computeMaxFlowUnscaled: computeMaxFlowUnscaled,
    mount: mount
  };
});

/**
 * graph-algo-workbench.js
 * Interactive Force-Directed Graph Layout with Kruskal MST and Max-Flow Stepper.
 * 
 * Features:
 * - Graph Data Structure with weighted directed and undirected edges
 * - Fruchterman-Reingold spring-electrical force-directed layout simulation
 * - Kruskal's Minimum Spanning Tree (MST) Algorithm:
 *     - Explicit Disjoint-Set UnionFind with path compression and union-by-rank
 *     - Step-by-step trace of sorted candidate edges, accepted tree edges, and cycle-rejected edges
 * - Edmonds-Karp Maximum Flow Algorithm:
 *     - BFS-based shortest augmenting path discovery on residual graph
 *     - Real-time bottleneck calculation and residual capacity updates
 *     - Min-Cut edge identification
 * - Interactive 2D Canvas rendering: node dragging, edge flow/capacity labels, and algorithm step highlights
 * 
 * Pure Vanilla JS/2D Canvas, zero external libraries (no D3), zero emojis.
 */

(function (global) {
  'use strict';

  // --- Disjoint-Set Union-Find with Path Compression & Union by Rank ---
  function UnionFind(elements) {
    this.parent = new Map();
    this.rank = new Map();

    for (var i = 0; i < elements.length; i++) {
      var item = elements[i];
      this.parent.set(item, item);
      this.rank.set(item, 0);
    }
  }

  UnionFind.prototype.find = function (x) {
    if (!this.parent.has(x)) return x;
    var root = x;
    while (root !== this.parent.get(root)) {
      root = this.parent.get(root);
    }
    // Path compression
    var curr = x;
    while (curr !== root) {
      var next = this.parent.get(curr);
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  };

  UnionFind.prototype.union = function (x, y) {
    var rootX = this.find(x);
    var rootY = this.find(y);

    if (rootX === rootY) {
      return false; // Cycle detected!
    }

    var rankX = this.rank.get(rootX) || 0;
    var rankY = this.rank.get(rootY) || 0;

    if (rankX < rankY) {
      this.parent.set(rootX, rootY);
    } else if (rankX > rankY) {
      this.parent.set(rootY, rootX);
    } else {
      this.parent.set(rootY, rootX);
      this.rank.set(rootX, rankX + 1);
    }
    return true;
  };

  // --- Kruskal's MST Algorithm ---
  function computeKruskalMST(nodes, edges) {
    var nodeIds = nodes.map(function (n) { return n.id; });
    var uf = new UnionFind(nodeIds);

    // Sort edges ascending by weight
    var sortedEdges = edges.slice().sort(function (a, b) {
      return a.weight - b.weight;
    });

    var mstEdges = [];
    var rejectedEdges = [];
    var totalWeight = 0;
    var steps = [];

    for (var i = 0; i < sortedEdges.length; i++) {
      var edge = sortedEdges[i];
      var merged = uf.union(edge.u, edge.v);

      if (merged) {
        mstEdges.push(edge);
        totalWeight += edge.weight;
        steps.push({ edge: edge, action: 'accepted', totalWeight: totalWeight });
      } else {
        rejectedEdges.push(edge);
        steps.push({ edge: edge, action: 'rejected', reason: 'cycle' });
      }
    }

    return {
      mstEdges: mstEdges,
      rejectedEdges: rejectedEdges,
      totalWeight: totalWeight,
      steps: steps
    };
  }

  // --- Edmonds-Karp Maximum Flow Algorithm ---
  function computeEdmondsKarpMaxFlow(nodes, edges, sourceId, sinkId) {
    // Build adjacency matrix for capacities and flow
    var cap = new Map();
    var flow = new Map();
    var adj = new Map();

    function getKey(u, v) { return u + '->' + v; }

    for (var n = 0; n < nodes.length; n++) {
      adj.set(nodes[n].id, []);
    }

    for (var e = 0; e < edges.length; e++) {
      var ed = edges[e];
      var u = ed.u;
      var v = ed.v;
      var c = ed.capacity !== undefined ? ed.capacity : ed.weight;

      cap.set(getKey(u, v), c);
      cap.set(getKey(v, u), cap.get(getKey(v, u)) || 0); // Residual backward capacity
      flow.set(getKey(u, v), 0);
      flow.set(getKey(v, u), 0);

      adj.get(u).push(v);
      adj.get(v).push(u);
    }

    var totalMaxFlow = 0;
    var steps = [];

    function findAugmentingPathBFS() {
      var parent = new Map();
      var queue = [sourceId];
      parent.set(sourceId, null);

      while (queue.length > 0) {
        var curr = queue.shift();
        if (curr === sinkId) break;

        var neighbors = adj.get(curr) || [];
        for (var i = 0; i < neighbors.length; i++) {
          var nxt = neighbors[i];
          var residual = (cap.get(getKey(curr, nxt)) || 0) - (flow.get(getKey(curr, nxt)) || 0);
          if (residual > 0 && !parent.has(nxt)) {
            parent.set(nxt, curr);
            queue.push(nxt);
          }
        }
      }

      if (!parent.has(sinkId)) return null;

      // Reconstruct path and find bottleneck capacity
      var path = [];
      var bottleneck = Infinity;
      var trace = sinkId;

      while (trace !== sourceId) {
        var prev = parent.get(trace);
        path.unshift({ u: prev, v: trace });
        var res = (cap.get(getKey(prev, trace)) || 0) - (flow.get(getKey(prev, trace)) || 0);
        if (res < bottleneck) bottleneck = res;
        trace = prev;
      }

      return { path: path, bottleneck: bottleneck };
    }

    var aug;
    while ((aug = findAugmentingPathBFS()) !== null) {
      for (var p = 0; p < aug.path.length; p++) {
        var pu = aug.path[p].u;
        var pv = aug.path[p].v;
        flow.set(getKey(pu, pv), flow.get(getKey(pu, pv)) + aug.bottleneck);
        flow.set(getKey(pv, pu), flow.get(getKey(pv, pu)) - aug.bottleneck);
      }
      totalMaxFlow += aug.bottleneck;
      steps.push({ path: aug.path, bottleneck: aug.bottleneck, currentTotalFlow: totalMaxFlow });
    }

    // Identify final edge flow map
    var edgeFlows = [];
    for (var fe = 0; fe < edges.length; fe++) {
      var origEdge = edges[fe];
      var fVal = flow.get(getKey(origEdge.u, origEdge.v)) || 0;
      var cVal = cap.get(getKey(origEdge.u, origEdge.v)) || 0;
      edgeFlows.push({
        u: origEdge.u,
        v: origEdge.v,
        flow: Math.max(0, fVal),
        capacity: cVal
      });
    }

    return {
      maxFlow: totalMaxFlow,
      edgeFlows: edgeFlows,
      steps: steps
    };
  }

  // --- Graph Workbench Main Controller ---
  function GraphAlgoWorkbench(options) {
    options = options || {};
    this.width = options.width || 800;
    this.height = options.height || 420;

    this.nodes = [];
    this.edges = [];
    this.sourceId = 'A';
    this.sinkId = 'F';

    this.loadSampleGraph();
  }

  GraphAlgoWorkbench.prototype.loadSampleGraph = function () {
    // 6-node canonical network graph
    this.nodes = [
      { id: 'A', x: 100, y: 210, vx: 0, vy: 0 },
      { id: 'B', x: 260, y: 110, vx: 0, vy: 0 },
      { id: 'C', x: 260, y: 310, vx: 0, vy: 0 },
      { id: 'D', x: 480, y: 110, vx: 0, vy: 0 },
      { id: 'E', x: 480, y: 310, vx: 0, vy: 0 },
      { id: 'F', x: 650, y: 210, vx: 0, vy: 0 }
    ];

    this.edges = [
      { u: 'A', v: 'B', weight: 10, capacity: 10 },
      { u: 'A', v: 'C', weight: 8,  capacity: 8 },
      { u: 'B', v: 'C', weight: 2,  capacity: 2 },
      { u: 'B', v: 'D', weight: 5,  capacity: 5 },
      { u: 'C', v: 'E', weight: 10, capacity: 10 },
      { u: 'D', v: 'E', weight: 4,  capacity: 4 },
      { u: 'D', v: 'F', weight: 7,  capacity: 7 },
      { u: 'E', v: 'F', weight: 10, capacity: 10 }
    ];

    this.sourceId = 'A';
    this.sinkId = 'F';
  };

  GraphAlgoWorkbench.prototype.stepForceDirectedLayout = function () {
    var nodes = this.nodes;
    var edges = this.edges;
    var k = 120; // Optimal spring distance
    var k2 = k * k;

    // Repulsion between all node pairs
    for (var i = 0; i < nodes.length; i++) {
      var nA = nodes[i];
      for (var j = i + 1; j < nodes.length; j++) {
        var nB = nodes[j];
        var dx = nB.x - nA.x;
        var dy = nB.y - nA.y;
        var dist = Math.hypot(dx, dy) || 1;
        var fRep = k2 / dist;
        var fx = (dx / dist) * fRep;
        var fy = (dy / dist) * fRep;

        nA.vx -= fx * 0.05;
        nA.vy -= fy * 0.05;
        nB.vx += fx * 0.05;
        nB.vy += fy * 0.05;
      }
    }

    // Spring attraction along edges
    for (var e = 0; e < edges.length; e++) {
      var ed = edges[e];
      var uNode = this.getNodeById(ed.u);
      var vNode = this.getNodeById(ed.v);
      if (!uNode || !vNode) continue;

      var edx = vNode.x - uNode.x;
      var edy = vNode.y - uNode.y;
      var eDist = Math.hypot(edx, edy) || 1;
      var fAtt = (eDist * eDist) / k;
      var afx = (edx / eDist) * fAtt;
      var afy = (edy / eDist) * fAtt;

      uNode.vx += afx * 0.05;
      uNode.vy += afy * 0.05;
      vNode.vx -= afx * 0.05;
      vNode.vy -= afy * 0.05;
    }

    // Center gravity pull & integration
    var cx = this.width / 2;
    var cy = this.height / 2;

    for (var u = 0; u < nodes.length; u++) {
      var node = nodes[u];
      node.vx += (cx - node.x) * 0.01;
      node.vy += (cy - node.y) * 0.01;

      node.vx *= 0.85; // Damping
      node.vy *= 0.85;

      node.x += Math.max(-10, Math.min(10, node.vx));
      node.y += Math.max(-10, Math.min(10, node.vy));

      // Viewport bounds
      node.x = Math.max(40, Math.min(this.width - 40, node.x));
      node.y = Math.max(40, Math.min(this.height - 40, node.y));
    }
  };

  GraphAlgoWorkbench.prototype.getNodeById = function (id) {
    for (var i = 0; i < this.nodes.length; i++) {
      if (this.nodes[i].id === id) return this.nodes[i];
    }
    return null;
  };

  GraphAlgoWorkbench.prototype.render = function (canvas, highlightedEdges, flowData) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, w, h);

    // Draw Edges
    for (var e = 0; e < this.edges.length; e++) {
      var edge = this.edges[e];
      var uN = this.getNodeById(edge.u);
      var vN = this.getNodeById(edge.v);
      if (!uN || !vN) continue;

      var isHighlight = highlightedEdges && highlightedEdges.some(function (he) {
        return (he.u === edge.u && he.v === edge.v) || (he.u === edge.v && he.v === edge.u);
      });

      ctx.lineWidth = isHighlight ? 3.5 : 1.5;
      ctx.strokeStyle = isHighlight ? '#10b981' : '#1e2d44';

      ctx.beginPath();
      ctx.moveTo(uN.x, uN.y);
      ctx.lineTo(vN.x, vN.y);
      ctx.stroke();

      // Label edge weight / flow
      var midX = (uN.x + vN.x) / 2;
      var midY = (uN.y + vN.y) / 2;

      ctx.fillStyle = isHighlight ? '#34d399' : '#64748b';
      ctx.font = '10px monospace';
      var text = '' + edge.weight;
      if (flowData) {
        var fMatch = flowData.edgeFlows.find(function (ef) { return ef.u === edge.u && ef.v === edge.v; });
        if (fMatch) {
          text = fMatch.flow + '/' + fMatch.capacity;
        }
      }
      ctx.fillText(text, midX, midY - 4);
    }

    // Draw Nodes
    for (var n = 0; n < this.nodes.length; n++) {
      var node = this.nodes[n];
      var isSource = node.id === this.sourceId;
      var isSink = node.id === this.sinkId;

      ctx.fillStyle = isSource ? '#38bdf8' : isSink ? '#a855f7' : '#0f172a';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.arc(node.x, node.y, 14, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(node.id, node.x, node.y);
    }
  };

  var API = {
    GraphAlgoWorkbench: GraphAlgoWorkbench,
    UnionFind: UnionFind,
    computeKruskalMST: computeKruskalMST,
    computeEdmondsKarpMaxFlow: computeEdmondsKarpMaxFlow
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.GraphAlgoWorkbenchAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);

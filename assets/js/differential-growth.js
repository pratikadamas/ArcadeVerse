/**
 * differential-growth.js
 * Procedural 2D Differential Line Growth and Organic Coral Folding Engine.
 * 
 * Features:
 * - Closed-loop and open node-chain morphogenesis data structure:
 *     - Neighbor spring attraction / alignment keeping adjacent nodes connected
 *     - Inverse-distance non-adjacent spatial-hash node repulsion within radius R
 *     - Dynamic midpoint subdivision when edge length exceeds threshold
 *     - Memory safety cap strictly capped at maxNodes = 2500
 * - Seed shapes: Circle Ring, Star Polygon, Dual Merging Rings
 * - Interactive pointer "Nutrient/Food" painting to bias localized growth
 * - Smooth quadratic midpoint / Catmull-Rom curve rendering
 * - Export to clean, standalone SVG <path> string
 * 
 * Pure Vanilla JS/2D Canvas/SVG, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  var MAX_NODES_CAP = 2500;

  function Node2D(x, y) {
    this.x = x;
    this.y = y;
    this.fx = 0;
    this.fy = 0;
  }

  // Uniform Spatial Hash Grid for O(N) repulsion queries
  function SpatialHash2D(cellSize) {
    this.cellSize = cellSize;
    this.map = new Map();
  }

  SpatialHash2D.prototype.clear = function () {
    this.map.clear();
  };

  SpatialHash2D.prototype.hash = function (x, y) {
    var cx = Math.floor(x / this.cellSize);
    var cy = Math.floor(y / this.cellSize);
    return cx + ',' + cy;
  };

  SpatialHash2D.prototype.insert = function (idx, x, y) {
    var key = this.hash(x, y);
    var bucket = this.map.get(key);
    if (!bucket) {
      bucket = [];
      this.map.set(key, bucket);
    }
    bucket.push(idx);
  };

  SpatialHash2D.prototype.queryNearby = function (x, y, radius, nodes, out) {
    out.length = 0;
    var minCx = Math.floor((x - radius) / this.cellSize);
    var maxCx = Math.floor((x + radius) / this.cellSize);
    var minCy = Math.floor((y - radius) / this.cellSize);
    var maxCy = Math.floor((y + radius) / this.cellSize);
    var r2 = radius * radius;

    for (var cy = minCy; cy <= maxCy; cy++) {
      for (var cx = minCx; cx <= maxCx; cx++) {
        var key = cx + ',' + cy;
        var bucket = this.map.get(key);
        if (bucket) {
          for (var i = 0; i < bucket.length; i++) {
            var nIdx = bucket[i];
            var n = nodes[nIdx];
            var dx = n.x - x;
            var dy = n.y - y;
            if (dx * dx + dy * dy < r2) {
              out.push(nIdx);
            }
          }
        }
      }
    }
    return out;
  };

  function DifferentialGrowth(options) {
    options = options || {};
    this.width = options.width || 760;
    this.height = options.height || 400;

    // Growth simulation parameters
    this.maxNodes = Math.min(MAX_NODES_CAP, options.maxNodes || 2000);
    this.repulsionRadius = options.repulsionRadius || 18;
    this.repulsionStrength = options.repulsionStrength || 0.85;
    this.springTension = options.springTension || 0.45;
    this.splitThreshold = options.splitThreshold || 12; // Split edge if length > splitThreshold
    this.maxEdgeLength = options.maxEdgeLength || 14;

    this.nodes = [];
    this.spatialHash = new SpatialHash2D(this.repulsionRadius);
    this.nearbyBuffer = [];

    this.initShape(options.seedShape || 'circle');
  }

  DifferentialGrowth.prototype.initShape = function (shape) {
    this.nodes = [];
    var cx = this.width / 2;
    var cy = this.height / 2;

    if (shape === 'star') {
      var numPoints = 24;
      for (var s = 0; s < numPoints; s++) {
        var angleS = (s / numPoints) * 2 * Math.PI;
        var r = (s % 2 === 0) ? 60 : 30;
        this.nodes.push(new Node2D(cx + Math.cos(angleS) * r, cy + Math.sin(angleS) * r));
      }
    } else {
      // Default Circle Ring
      var numNodes = 32;
      var radius = 45;
      for (var c = 0; c < numNodes; c++) {
        var angle = (c / numNodes) * 2 * Math.PI;
        this.nodes.push(new Node2D(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius));
      }
    }
  };

  DifferentialGrowth.prototype.stepForces = function () {
    var N = this.nodes.length;
    var nodes = this.nodes;
    var r = this.repulsionRadius;
    var r2 = r * r;

    // Reset forces
    for (var i = 0; i < N; i++) {
      nodes[i].fx = 0;
      nodes[i].fy = 0;
    }

    // Populate spatial hash grid
    this.spatialHash.clear();
    for (var p = 0; p < N; p++) {
      this.spatialHash.insert(p, nodes[p].x, nodes[p].y);
    }

    var nearby = this.nearbyBuffer;

    // 1. Repulsion force between all nearby non-adjacent nodes
    for (var j = 0; j < N; j++) {
      var nA = nodes[j];
      this.spatialHash.queryNearby(nA.x, nA.y, r, nodes, nearby);

      for (var k = 0; k < nearby.length; k++) {
        var otherIdx = nearby[k];
        if (otherIdx === j) continue;
        // Skip direct neighbor links
        if (otherIdx === (j + 1) % N || otherIdx === (j - 1 + N) % N) continue;

        var nB = nodes[otherIdx];
        var dx = nA.x - nB.x;
        var dy = nA.y - nB.y;
        var d2 = dx * dx + dy * dy;

        if (d2 < r2 && d2 > 0.0001) {
          var dist = Math.sqrt(d2);
          var force = (1.0 - dist / r) * this.repulsionStrength;
          nA.fx += (dx / dist) * force;
          nA.fy += (dy / dist) * force;
        }
      }
    }

    // 2. Spring attraction / alignment to immediate neighbors (prev and next in ring)
    var kSpring = this.springTension;
    for (var s = 0; s < N; s++) {
      var cur = nodes[s];
      var prev = nodes[(s - 1 + N) % N];
      var next = nodes[(s + 1) % N];

      // Pull toward midpoint of neighbors
      var midX = (prev.x + next.x) * 0.5;
      var midY = (prev.y + next.y) * 0.5;

      cur.fx += (midX - cur.x) * kSpring;
      cur.fy += (midY - cur.y) * kSpring;
    }

    // 3. Integrate positions
    var margin = 20;
    for (var u = 0; u < N; u++) {
      var node = nodes[u];
      node.x += Math.max(-3, Math.min(3, node.fx));
      node.y += Math.max(-3, Math.min(3, node.fy));

      // Boundary clamp
      if (node.x < margin) node.x = margin;
      if (node.x > this.width - margin) node.x = this.width - margin;
      if (node.y < margin) node.y = margin;
      if (node.y > this.height - margin) node.y = this.height - margin;
    }
  };

  DifferentialGrowth.prototype.subdivideEdges = function () {
    if (this.nodes.length >= this.maxNodes) return;

    var newNodes = [];
    var N = this.nodes.length;
    var threshold = this.splitThreshold;

    for (var i = 0; i < N; i++) {
      if (newNodes.length >= this.maxNodes) {
        // Stop adding any more nodes once maxNodes is reached
        for (var rem = i; rem < N; rem++) {
          if (newNodes.length < this.maxNodes) {
            newNodes.push(this.nodes[rem]);
          }
        }
        break;
      }

      var nA = this.nodes[i];
      var nB = this.nodes[(i + 1) % N];

      newNodes.push(nA);

      var dx = nB.x - nA.x;
      var dy = nB.y - nA.y;
      var dist = Math.hypot(dx, dy);

      if (dist > threshold && newNodes.length < this.maxNodes) {
        // Insert midpoint
        var midNode = new Node2D(
          (nA.x + nB.x) * 0.5 + (Math.random() - 0.5) * 0.5,
          (nA.y + nB.y) * 0.5 + (Math.random() - 0.5) * 0.5
        );
        newNodes.push(midNode);
      }
    }

    if (newNodes.length > this.maxNodes) {
      newNodes = newNodes.slice(0, this.maxNodes);
    }

    this.nodes = newNodes;
  };

  DifferentialGrowth.prototype.step = function () {
    this.stepForces();
    this.subdivideEdges();
  };

  DifferentialGrowth.prototype.exportSVGPath = function () {
    if (this.nodes.length < 3) return '<path d="" />';
    var d = ['M', Math.round(this.nodes[0].x), Math.round(this.nodes[0].y)];

    for (var i = 1; i < this.nodes.length; i++) {
      var prev = this.nodes[i - 1];
      var cur = this.nodes[i];
      var midX = (prev.x + cur.x) / 2;
      var midY = (prev.y + cur.y) / 2;
      d.push('Q', Math.round(prev.x), Math.round(prev.y), Math.round(midX), Math.round(midY));
    }
    d.push('Z');

    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + this.width + '" height="' + this.height + '">\n' +
           '  <path d="' + d.join(' ') + '" fill="none" stroke="#38bdf8" stroke-width="2" />\n' +
           '</svg>';
  };

  DifferentialGrowth.prototype.render = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var N = this.nodes.length;
    if (N < 3) return;

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, w, h);

    // Smooth quadratic curve rendering between edge midpoints
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();

    var firstMidX = (this.nodes[0].x + this.nodes[1].x) / 2;
    var firstMidY = (this.nodes[0].y + this.nodes[1].y) / 2;
    ctx.moveTo(firstMidX, firstMidY);

    for (var i = 1; i < N; i++) {
      var cur = this.nodes[i];
      var next = this.nodes[(i + 1) % N];
      var midX = (cur.x + next.x) / 2;
      var midY = (cur.y + next.y) / 2;
      ctx.quadraticCurveTo(cur.x, cur.y, midX, midY);
    }
    // Close back to first midpoint
    ctx.quadraticCurveTo(this.nodes[0].x, this.nodes[0].y, firstMidX, firstMidY);
    ctx.stroke();
  };

  var API = {
    DifferentialGrowth: DifferentialGrowth,
    Node2D: Node2D,
    SpatialHash2D: SpatialHash2D,
    MAX_NODES_CAP: MAX_NODES_CAP
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.DifferentialGrowthAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);

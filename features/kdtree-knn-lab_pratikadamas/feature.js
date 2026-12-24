/**
 * ArcadeVerse - Interactive 2D K-D Tree Spatial Partitioning & KNN Pruning Lab
 * Architectural Implementation for Issue #1812
 *
 * - Balanced 2D K-D Tree builder (splitAxis = depth % 2, median partitioning).
 * - Dynamic point insertion and Orthogonal Range Box Query ([x1..x2, y1..y2]).
 * - K-Nearest-Neighbor (k = 1..10) Priority-Queue Search with step-by-step trace
 *   recording (visit-node, update-best, prune-branch, backtrack-crosses-plane).
 * - Interactive 2D Canvas rendering orthogonal partition lines by depth, glowing
 *   k-radius search hyperspheres, greyed-out pruned subtrees, and Visits Saved metric.
 * - 100% Pure Vanilla JS; zero external spatial libraries, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKDTreeLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_WIDTH = 680;
  var DEFAULT_HEIGHT = 480;

  function distSq(a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    return dx * dx + dy * dy;
  }

  /**
   * Builds a balanced 2D K-D Tree via median partitioning (splitAxis = depth % 2).
   *
   * @param {Array<{id?: string, x: number, y: number}>} points
   * @param {number} [depth=0]
   * @param {Object} [bounds] - { minX, maxX, minY, maxY }
   * @returns {Object|null} Root KDNode
   */
  function buildKDTree(points, depth, bounds) {
    if (!Array.isArray(points) || points.length === 0) return null;

    var d = depth || 0;
    var axis = d % 2;
    var box = bounds || { minX: 0, maxX: DEFAULT_WIDTH, minY: 0, maxY: DEFAULT_HEIGHT };

    var sorted = points.slice().sort(function (a, b) {
      if (axis === 0) return a.x !== b.x ? a.x - b.x : a.y - b.y;
      return a.y !== b.y ? a.y - b.y : a.x - b.x;
    });

    var mid = Math.floor(sorted.length / 2);
    var pt = sorted[mid];

    var leftBox = axis === 0
      ? { minX: box.minX, maxX: pt.x, minY: box.minY, maxY: box.maxY }
      : { minX: box.minX, maxX: box.maxX, minY: box.minY, maxY: pt.y };

    var rightBox = axis === 0
      ? { minX: pt.x, maxX: box.maxX, minY: box.minY, maxY: box.maxY }
      : { minX: box.minX, maxX: box.maxX, minY: pt.y, maxY: box.maxY };

    var left = buildKDTree(sorted.slice(0, mid), d + 1, leftBox);
    var right = buildKDTree(sorted.slice(mid + 1), d + 1, rightBox);

    return {
      id: pt.id !== undefined ? pt.id : (pt.x + ',' + pt.y + '@' + d),
      x: pt.x,
      y: pt.y,
      point: pt,
      axis: axis,
      depth: d,
      bounds: box,
      left: left,
      right: right,
      subtreeCount: 1 + (left ? left.subtreeCount : 0) + (right ? right.subtreeCount : 0)
    };
  }

  /**
   * Dynamically inserts a point into an existing K-D Tree.
   */
  function insertPoint(node, pt, depth, bounds) {
    var d = depth || 0;
    var box = bounds || { minX: 0, maxX: DEFAULT_WIDTH, minY: 0, maxY: DEFAULT_HEIGHT };
    if (!node) {
      return {
        id: pt.id !== undefined ? pt.id : (pt.x + ',' + pt.y + '@' + d),
        x: pt.x,
        y: pt.y,
        point: pt,
        axis: d % 2,
        depth: d,
        bounds: box,
        left: null,
        right: null,
        subtreeCount: 1
      };
    }

    var axis = node.axis;
    var goLeft = axis === 0 ? (pt.x < node.x) : (pt.y < node.y);
    if (goLeft) {
      var lBox = axis === 0
        ? { minX: node.bounds.minX, maxX: node.x, minY: node.bounds.minY, maxY: node.bounds.maxY }
        : { minX: node.bounds.minX, maxX: node.bounds.maxX, minY: node.bounds.minY, maxY: node.y };
      node.left = insertPoint(node.left, pt, d + 1, lBox);
    } else {
      var rBox = axis === 0
        ? { minX: node.x, maxX: node.bounds.maxX, minY: node.bounds.minY, maxY: node.bounds.maxY }
        : { minX: node.bounds.minX, maxX: node.bounds.maxX, minY: node.y, maxY: node.bounds.maxY };
      node.right = insertPoint(node.right, pt, d + 1, rBox);
    }
    node.subtreeCount = 1 + (node.left ? node.left.subtreeCount : 0) + (node.right ? node.right.subtreeCount : 0);
    return node;
  }

  /**
   * Orthogonal Range Box Query ([x1..x2, y1..y2]) with bounding-box pruning.
   */
  function rangeQuery(root, rect) {
    if (!root || !rect) return { matches: [], visitedCount: 0, prunedNodes: [] };

    var minX = Math.min(rect.x1, rect.x2);
    var maxX = Math.max(rect.x1, rect.x2);
    var minY = Math.min(rect.y1, rect.y2);
    var maxY = Math.max(rect.y1, rect.y2);

    var matches = [];
    var prunedNodes = [];
    var visitedCount = 0;

    function boxesIntersect(b) {
      return !(b.maxX < minX || b.minX > maxX || b.maxY < minY || b.minY > maxY);
    }

    function walk(node) {
      if (!node) return;
      if (!boxesIntersect(node.bounds)) {
        prunedNodes.push(node);
        return;
      }

      visitedCount += 1;
      if (node.x >= minX && node.x <= maxX && node.y >= minY && node.y <= maxY) {
        matches.push(node.point);
      }

      walk(node.left);
      walk(node.right);
    }

    walk(root);
    return { matches: matches, visitedCount: visitedCount, prunedNodes: prunedNodes };
  }

  /**
   * K-Nearest-Neighbor (KNN) Priority-Queue Search with hypersphere branch pruning
   * and step-by-step trace recording.
   *
   * @param {Object} root
   * @param {{ x: number, y: number }} target
   * @param {number} k
   * @returns {Object} { neighbors, radius, visitedCount, prunedNodes, trace }
   */
  function knnSearch(root, target, k) {
    var limit = Math.max(1, Math.min(20, Math.round(Number(k) || 1)));
    if (!root || !target) {
      return { neighbors: [], radius: 0, visitedCount: 0, prunedNodes: [], trace: [] };
    }

    // Bounded max-sorted priority list (kept sorted ascending by distSq)
    var best = [];
    var visitedCount = 0;
    var prunedNodes = [];
    var trace = [];

    function getWorstDistSq() {
      return best.length < limit ? Infinity : best[best.length - 1].distSq;
    }

    function getCurrentRadius() {
      return best.length === 0 ? 0 : Math.sqrt(best[best.length - 1].distSq);
    }

    function pushCandidate(node, dSq) {
      if (best.length < limit || dSq < best[best.length - 1].distSq) {
        best.push({ point: node.point, node: node, distSq: dSq, dist: Math.sqrt(dSq) });
        best.sort(function (a, b) { return a.distSq - b.distSq; });
        if (best.length > limit) best.pop();
        return true;
      }
      return false;
    }

    function search(node) {
      if (!node) return;
      visitedCount += 1;

      var dSq = distSq(target, node);
      trace.push({ type: 'visit-node', node: node, radius: getCurrentRadius() });

      if (pushCandidate(node, dSq)) {
        trace.push({
          type: 'update-best',
          node: node,
          radius: getCurrentRadius(),
          bestIds: best.map(function (b) { return b.node.id; })
        });
      }

      var diff = node.axis === 0 ? (target.x - node.x) : (target.y - node.y);
      var nearBranch = diff <= 0 ? node.left : node.right;
      var farBranch = diff <= 0 ? node.right : node.left;

      search(nearBranch);

      // Check if hypersphere crosses splitting plane
      if (farBranch) {
        if (best.length < limit || diff * diff <= getWorstDistSq()) {
          trace.push({
            type: 'backtrack-crosses-plane',
            node: node,
            axis: node.axis,
            radius: getCurrentRadius()
          });
          search(farBranch);
        } else {
          prunedNodes.push(farBranch);
          trace.push({
            type: 'prune-branch',
            prunedNode: farBranch,
            parentNode: node,
            radius: getCurrentRadius()
          });
        }
      }
    }

    search(root);

    return {
      neighbors: best.map(function (b) { return { point: b.point, dist: b.dist, distSq: b.distSq }; }),
      radius: getCurrentRadius(),
      visitedCount: visitedCount,
      prunedNodes: prunedNodes,
      trace: trace
    };
  }

  // =========================================================================
  // Interactive 2D Canvas Lab UI
  // =========================================================================

  var DEPTH_COLORS = ['#22d3ee', '#a855f7', '#f59e0b', '#ec4899', '#38bdf8', '#10b981'];

  var labState = {
    points: [],
    root: null,
    mode: 'knn', // 'add' | 'knn' | 'range'
    k: 3,
    queryPoint: { x: 340, y: 240 },
    rangeRect: null,
    dragStart: null,
    lastKnnResult: null,
    lastRangeResult: null,
    stepIndex: -1
  };

  function generatePresetPoints(preset) {
    var pts = [];
    if (preset === 'clustered') {
      var centers = [[170, 140], [500, 150], [220, 360], [510, 350]];
      for (var c = 0; c < centers.length; c++) {
        for (var i = 0; i < 12; i++) {
          pts.push({
            id: 'C' + c + '-' + i,
            x: Math.round(centers[c][0] + (Math.random() - 0.5) * 110),
            y: Math.round(centers[c][1] + (Math.random() - 0.5) * 100)
          });
        }
      }
    } else if (preset === 'duplicates') {
      for (var gx = 100; gx <= 580; gx += 96) {
        for (var gy = 90; gy <= 390; gy += 75) {
          pts.push({ id: 'G-' + gx + '-' + gy, x: gx, y: gy });
        }
      }
      pts.push({ id: 'DUP-1', x: 292, y: 240 });
      pts.push({ id: 'DUP-2', x: 292, y: 240 });
    } else {
      for (var u = 0; u < 42; u++) {
        pts.push({
          id: 'P' + u,
          x: Math.round(32 + Math.random() * (DEFAULT_WIDTH - 64)),
          y: Math.round(32 + Math.random() * (DEFAULT_HEIGHT - 64))
        });
      }
    }
    return pts;
  }

  function rebuildAndSolve() {
    labState.root = buildKDTree(labState.points, 0, {
      minX: 0,
      maxX: DEFAULT_WIDTH,
      minY: 0,
      maxY: DEFAULT_HEIGHT
    });
    if (labState.mode === 'range' && labState.rangeRect) {
      labState.lastRangeResult = rangeQuery(labState.root, labState.rangeRect);
      labState.lastKnnResult = null;
    } else {
      labState.lastKnnResult = knnSearch(labState.root, labState.queryPoint, labState.k);
      labState.lastRangeResult = null;
    }
    labState.stepIndex = -1;
    updateTelemetry();
    renderCanvas();
  }

  function updateTelemetry() {
    if (typeof document === 'undefined') return;
    var metricsEl = document.getElementById('kdt-metrics-box');
    var traceEl = document.getElementById('kdt-trace-log');
    var total = labState.points.length;

    if (labState.lastKnnResult && metricsEl) {
      var visited = labState.lastKnnResult.visitedCount;
      var saved = Math.max(0, total - visited);
      var pct = total > 0 ? Math.round((saved / total) * 100) : 0;
      metricsEl.textContent =
        'Points (N): ' + total + ' | Visited: ' + visited + '\n' +
        'Visits Saved: ' + saved + ' (' + pct + '% pruned)\n' +
        'Hypersphere R: ' + labState.lastKnnResult.radius.toFixed(1) + ' px';
    } else if (labState.lastRangeResult && metricsEl) {
      metricsEl.textContent =
        'Points (N): ' + total + ' | Visited: ' + labState.lastRangeResult.visitedCount + '\n' +
        'Range Matches: ' + labState.lastRangeResult.matches.length;
    }

    if (traceEl && labState.lastKnnResult) {
      var lines = labState.lastKnnResult.trace.map(function (ev, idx) {
        var prefix = (idx === labState.stepIndex ? '> ' : '  ') + (idx + 1) + '. ';
        if (ev.type === 'prune-branch') return prefix + 'PRUNE subtree (' + ev.prunedNode.subtreeCount + ' pts)';
        if (ev.type === 'backtrack-crosses-plane') return prefix + 'BACKTRACK crosses split ' + ev.node.id;
        if (ev.type === 'update-best') return prefix + 'UPDATE best (' + ev.node.id + ') R=' + ev.radius.toFixed(1);
        return prefix + 'VISIT ' + ev.node.id;
      });
      traceEl.textContent = lines.join('\n');
    }
  }

  function renderCanvas() {
    if (typeof document === 'undefined') return;
    var canvas = document.getElementById('kdt-canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 1. Shade pruned subtree bounding boxes
    var pruned = labState.lastKnnResult
      ? labState.lastKnnResult.prunedNodes
      : (labState.lastRangeResult ? labState.lastRangeResult.prunedNodes : []);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
    for (var p = 0; p < pruned.length; p++) {
      var b = pruned[p].bounds;
      ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    }

    // 2. Draw orthogonal splitting partitions colored by depth
    function drawPartitions(node) {
      if (!node) return;
      ctx.beginPath();
      if (node.axis === 0) {
        ctx.moveTo(node.x, node.bounds.minY);
        ctx.lineTo(node.x, node.bounds.maxY);
      } else {
        ctx.moveTo(node.bounds.minX, node.y);
        ctx.lineTo(node.bounds.maxX, node.y);
      }
      ctx.strokeStyle = DEPTH_COLORS[node.depth % DEPTH_COLORS.length];
      ctx.globalAlpha = Math.max(0.22, 0.85 - node.depth * 0.1);
      ctx.lineWidth = Math.max(1, 2.4 - node.depth * 0.25);
      ctx.stroke();
      ctx.globalAlpha = 1;

      drawPartitions(node.left);
      drawPartitions(node.right);
    }
    drawPartitions(labState.root);

    // 3. Draw Range Box or KNN Hypersphere
    var highlightSet = new Set();
    if (labState.lastKnnResult) {
      var r = labState.lastKnnResult.radius;
      var qp = labState.queryPoint;
      ctx.beginPath();
      ctx.arc(qp.x, qp.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.09)';
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.stroke();

      labState.lastKnnResult.neighbors.forEach(function (n) {
        highlightSet.add(n.point);
        ctx.beginPath();
        ctx.moveTo(qp.x, qp.y);
        ctx.lineTo(n.point.x, n.point.y);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });

      // Query cursor
      ctx.beginPath();
      ctx.arc(qp.x, qp.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#f43f5e';
      ctx.fill();
    } else if (labState.rangeRect) {
      var rx = Math.min(labState.rangeRect.x1, labState.rangeRect.x2);
      var ry = Math.min(labState.rangeRect.y1, labState.rangeRect.y2);
      var rw = Math.abs(labState.rangeRect.x2 - labState.rangeRect.x1);
      var rh = Math.abs(labState.rangeRect.y2 - labState.rangeRect.y1);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.12)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (labState.lastRangeResult) {
        labState.lastRangeResult.matches.forEach(function (m) { highlightSet.add(m); });
      }
    }

    // 4. Draw all points
    for (var i = 0; i < labState.points.length; i++) {
      var pt = labState.points[i];
      var isHit = highlightSet.has(pt);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isHit ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = isHit ? '#6ee7b7' : '#e2e8f0';
      ctx.fill();
      if (isHit) {
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function ensureModal() {
    if (typeof document === 'undefined') return null;
    var existing = document.getElementById('kdt-lab-modal');
    if (existing) return existing;

    var html = '' +
      '<div class="kdt-modal-overlay" id="kdt-lab-modal" role="dialog" aria-modal="true" aria-labelledby="kdt-modal-title" aria-hidden="true">' +
      '  <div class="kdt-modal-card">' +
      '    <div class="kdt-header">' +
      '      <div class="kdt-title-wrap">' +
      '        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="12" y1="3" x2="12" y2="21"></line><line x1="3" y1="12" x2="12" y2="12"></line></svg>' +
      '        <h3 class="kdt-title" id="kdt-modal-title">2D K-D Tree Spatial Partitioning &amp; KNN Pruning Lab</h3>' +
      '      </div>' +
      '      <button type="button" class="kdt-close-btn" id="kdt-close-btn" aria-label="Close K-D Tree Lab">' +
      '        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
      '      </button>' +
      '    </div>' +
      '    <div class="kdt-workspace">' +
      '      <div class="kdt-sidebar">' +
      '        <div class="kdt-field">' +
      '          <span class="kdt-label">Interaction Mode</span>' +
      '          <div class="kdt-mode-group">' +
      '            <button type="button" class="kdt-btn is-active" id="kdt-mode-knn">KNN</button>' +
      '            <button type="button" class="kdt-btn" id="kdt-mode-range">Range Box</button>' +
      '            <button type="button" class="kdt-btn" id="kdt-mode-add">Add Pts</button>' +
      '          </div>' +
      '        </div>' +
      '        <div class="kdt-field">' +
      '          <label class="kdt-label" for="kdt-k-range"><span>K Neighbors</span><span id="kdt-k-val">3</span></label>' +
      '          <input type="range" class="kdt-range" id="kdt-k-range" min="1" max="10" value="3">' +
      '        </div>' +
      '        <div class="kdt-field">' +
      '          <label class="kdt-label" for="kdt-preset-select">Dataset Preset</label>' +
      '          <select class="kdt-select" id="kdt-preset-select">' +
      '            <option value="uniform">Uniform Random (42 pts)</option>' +
      '            <option value="clustered" selected>Clustered Galaxies (48 pts)</option>' +
      '            <option value="duplicates">Grid + Duplicates</option>' +
      '          </select>' +
      '        </div>' +
      '        <div class="kdt-btn-row">' +
      '          <button type="button" class="kdt-btn" id="kdt-step-btn">Step Trace</button>' +
      '          <button type="button" class="kdt-btn" id="kdt-clear-btn">Clear Points</button>' +
      '        </div>' +
      '        <div class="kdt-metrics-box" id="kdt-metrics-box">Points: 0</div>' +
      '        <div class="kdt-field">' +
      '          <span class="kdt-label">KNN Pruning Trace</span>' +
      '          <pre class="kdt-trace-log" id="kdt-trace-log"></pre>' +
      '        </div>' +
      '      </div>' +
      '      <div class="kdt-canvas-stage">' +
      '        <canvas class="kdt-canvas" id="kdt-canvas" width="680" height="480"></canvas>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    document.body.appendChild(wrap.firstElementChild);

    var modal = document.getElementById('kdt-lab-modal');
    document.getElementById('kdt-close-btn').addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });

    function setMode(m) {
      labState.mode = m;
      document.getElementById('kdt-mode-knn').classList.toggle('is-active', m === 'knn');
      document.getElementById('kdt-mode-range').classList.toggle('is-active', m === 'range');
      document.getElementById('kdt-mode-add').classList.toggle('is-active', m === 'add');
      rebuildAndSolve();
    }

    document.getElementById('kdt-mode-knn').addEventListener('click', function () { setMode('knn'); });
    document.getElementById('kdt-mode-range').addEventListener('click', function () { setMode('range'); });
    document.getElementById('kdt-mode-add').addEventListener('click', function () { setMode('add'); });

    document.getElementById('kdt-k-range').addEventListener('input', function (e) {
      labState.k = parseInt(e.target.value, 10) || 3;
      document.getElementById('kdt-k-val').textContent = String(labState.k);
      rebuildAndSolve();
    });

    document.getElementById('kdt-preset-select').addEventListener('change', function (e) {
      labState.points = generatePresetPoints(e.target.value);
      rebuildAndSolve();
    });

    document.getElementById('kdt-step-btn').addEventListener('click', function () {
      if (!labState.lastKnnResult || labState.lastKnnResult.trace.length === 0) return;
      labState.stepIndex = (labState.stepIndex + 1) % labState.lastKnnResult.trace.length;
      updateTelemetry();
    });

    document.getElementById('kdt-clear-btn').addEventListener('click', function () {
      labState.points = [];
      rebuildAndSolve();
    });

    var canvas = document.getElementById('kdt-canvas');
    function getCanvasCoords(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: Math.round(((e.clientX - rect.left) / rect.width) * canvas.width),
        y: Math.round(((e.clientY - rect.top) / rect.height) * canvas.height)
      };
    }

    canvas.addEventListener('pointerdown', function (e) {
      var pos = getCanvasCoords(e);
      if (labState.mode === 'add') {
        labState.points.push({ id: 'U' + labState.points.length, x: pos.x, y: pos.y });
        rebuildAndSolve();
      } else if (labState.mode === 'range') {
        labState.dragStart = pos;
        labState.rangeRect = { x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y };
        rebuildAndSolve();
      } else {
        labState.queryPoint = pos;
        rebuildAndSolve();
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      var pos = getCanvasCoords(e);
      if (labState.mode === 'range' && labState.dragStart) {
        labState.rangeRect = { x1: labState.dragStart.x, y1: labState.dragStart.y, x2: pos.x, y2: pos.y };
        rebuildAndSolve();
      } else if (labState.mode === 'knn' && e.buttons === 1) {
        labState.queryPoint = pos;
        rebuildAndSolve();
      }
    });

    window.addEventListener('pointerup', function () {
      labState.dragStart = null;
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        closeModal();
      }
    });

    return modal;
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    var modal = ensureModal();
    if (!modal) return;
    if (labState.points.length === 0) {
      labState.points = generatePresetPoints('clustered');
    }
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    rebuildAndSolve();
  }

  function closeModal() {
    if (typeof document === 'undefined') return;
    var modal = document.getElementById('kdt-lab-modal');
    if (modal) {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('kdtree-lab-trigger-btn')) return;

    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'kdtree-lab-trigger-btn';
    btn.type = 'button';
    btn.className = 'kdt-nav-btn';
    btn.setAttribute('aria-label', 'Open 2D K-D Tree & KNN Pruning Lab');
    btn.setAttribute('title', '2D K-D Tree & KNN Pruning Lab');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="12" y1="3" x2="12" y2="21"></line><line x1="3" y1="12" x2="12" y2="12"></line>' +
      '</svg>';

    btn.addEventListener('click', openModal);
    navActions.prepend(btn);
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', injectNavbarTrigger);
    } else {
      injectNavbarTrigger();
    }
  }

  return {
    buildKDTree: buildKDTree,
    insertPoint: insertPoint,
    rangeQuery: rangeQuery,
    knnSearch: knnSearch,
    openModal: openModal,
    closeModal: closeModal
  };
});

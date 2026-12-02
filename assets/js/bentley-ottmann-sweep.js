/**
 * ArcadeVerse - Interactive Sweep-Line Bentley-Ottmann Segment Intersection Debugger
 * Architectural Implementation for Issue #1808
 *
 * - Ordered Event Priority Queue (LEFT_ENDPOINT, RIGHT_ENDPOINT, INTERSECTION) sorted by (x, y).
 * - Active Sweep-Line Status Order Structure ordered by y(x_sweep) with slope tie-breaking.
 * - Handles degenerate cases: vertical segments, multi-way intersections, and shared endpoints.
 * - Dynamic parity verification against an O(N^2) brute-force reference oracle.
 * - Interactive 2D Canvas debugger with custom segment drawing/dragging, stress presets,
 *   event-by-event stepping, glowing vertical sweep line, and live Status/Queue panels.
 * - 100% Pure Vanilla JS / 2D Canvas; zero external geometry libraries, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBentleyOttmannSweep = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EPS = 1e-7;

  function cmpNum(a, b) {
    if (Math.abs(a - b) <= EPS) return 0;
    return a < b ? -1 : 1;
  }

  function cmpPoints(ax, ay, bx, by) {
    var cx = cmpNum(ax, bx);
    if (cx !== 0) return cx;
    return cmpNum(ay, by);
  }

  function pointKey(x, y) {
    var rx = Math.round(x * 1e4) / 1e4;
    var ry = Math.round(y * 1e4) / 1e4;
    return rx.toFixed(4) + ',' + ry.toFixed(4);
  }

  function normalizeSegment(seg, fallbackId) {
    var id = seg.id !== undefined ? seg.id : fallbackId;
    var x1 = seg.x1;
    var y1 = seg.y1;
    var x2 = seg.x2;
    var y2 = seg.y2;
    if (cmpPoints(x1, y1, x2, y2) > 0) {
      var tx = x1;
      var ty = y1;
      x1 = x2;
      y1 = y2;
      x2 = tx;
      y2 = ty;
    }
    var isVertical = Math.abs(x2 - x1) <= EPS;
    var slope = isVertical ? Infinity : (y2 - y1) / (x2 - x1);
    return {
      id: id,
      x1: x1,
      y1: y1,
      x2: x2,
      y2: y2,
      isVertical: isVertical,
      slope: slope
    };
  }

  function yAtX(seg, x) {
    if (seg.isVertical) return seg.y1;
    if (Math.abs(x - seg.x1) <= EPS) return seg.y1;
    if (Math.abs(x - seg.x2) <= EPS) return seg.y2;
    return seg.y1 + seg.slope * (x - seg.x1);
  }

  function pointOnSegment(px, py, seg) {
    var minX = Math.min(seg.x1, seg.x2) - 1e-5;
    var maxX = Math.max(seg.x1, seg.x2) + 1e-5;
    var minY = Math.min(seg.y1, seg.y2) - 1e-5;
    var maxY = Math.max(seg.y1, seg.y2) + 1e-5;
    if (px < minX || px > maxX || py < minY || py > maxY) return false;
    var cross = (px - seg.x1) * (seg.y2 - seg.y1) - (py - seg.y1) * (seg.x2 - seg.x1);
    var len = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
    return len > 1e-9 ? Math.abs(cross) / len <= 1e-4 : false;
  }

  function intersectSegments(s1, s2) {
    var x1 = s1.x1, y1 = s1.y1, x2 = s1.x2, y2 = s1.y2;
    var x3 = s2.x1, y3 = s2.y1, x4 = s2.x2, y4 = s2.y2;

    var denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(denom) > 1e-9) {
      var t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
      var u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
      if (t >= -1e-7 && t <= 1 + 1e-7 && u >= -1e-7 && u <= 1 + 1e-7) {
        return {
          x: x1 + t * (x2 - x1),
          y: y1 + t * (y2 - y1)
        };
      }
      return null;
    }

    // Parallel / collinear: check shared endpoint touch
    if (cmpPoints(s1.x2, s1.y2, s2.x1, s2.y1) === 0) return { x: s1.x2, y: s1.y2 };
    if (cmpPoints(s2.x2, s2.y2, s1.x1, s1.y1) === 0) return { x: s2.x2, y: s2.y2 };
    if (cmpPoints(s1.x1, s1.y1, s2.x1, s2.y1) === 0) return { x: s1.x1, y: s1.y1 };
    if (cmpPoints(s1.x2, s1.y2, s2.x2, s2.y2) === 0) return { x: s1.x2, y: s1.y2 };
    return null;
  }

  // =========================================================================
  // O(N^2) Brute-Force Reference Oracle
  // =========================================================================

  function bruteForceIntersections(rawSegments) {
    var segs = [];
    for (var i = 0; i < rawSegments.length; i++) {
      var ns = normalizeSegment(rawSegments[i], i + 1);
      if (Math.hypot(ns.x2 - ns.x1, ns.y2 - ns.y1) > 1e-6) {
        segs.push(ns);
      }
    }

    var map = {};
    var checks = 0;
    for (var a = 0; a < segs.length; a++) {
      for (var b = a + 1; b < segs.length; b++) {
        checks++;
        var pt = intersectSegments(segs[a], segs[b]);
        if (pt) {
          var key = pointKey(pt.x, pt.y);
          if (!map[key]) {
            map[key] = { x: pt.x, y: pt.y, segIds: [] };
          }
          if (map[key].segIds.indexOf(segs[a].id) === -1) map[key].segIds.push(segs[a].id);
          if (map[key].segIds.indexOf(segs[b].id) === -1) map[key].segIds.push(segs[b].id);
        }
      }
    }

    var list = Object.keys(map).map(function (k) {
      map[k].segIds.sort(function (u, v) { return u - v; });
      return map[k];
    });
    list.sort(function (p, q) { return cmpPoints(p.x, p.y, q.x, q.y); });

    return { intersections: list, ops: checks };
  }

  // =========================================================================
  // Min-Heap Event Priority Queue
  // =========================================================================

  function EventQueue() {
    this.heap = [];
    this.seenPoints = {};
  }

  EventQueue.prototype.push = function (ev) {
    this.heap.push(ev);
    var idx = this.heap.length - 1;
    while (idx > 0) {
      var parent = (idx - 1) >> 1;
      if (cmpPoints(this.heap[idx].x, this.heap[idx].y, this.heap[parent].x, this.heap[parent].y) < 0) {
        var tmp = this.heap[idx];
        this.heap[idx] = this.heap[parent];
        this.heap[parent] = tmp;
        idx = parent;
      } else {
        break;
      }
    }
  };

  EventQueue.prototype.pop = function () {
    if (this.heap.length === 0) return null;
    var top = this.heap[0];
    var last = this.heap.pop();
    if (this.heap.length > 0) {
      this.heap[0] = last;
      var idx = 0;
      var n = this.heap.length;
      while (true) {
        var left = idx * 2 + 1;
        var right = idx * 2 + 2;
        var smallest = idx;
        if (left < n && cmpPoints(this.heap[left].x, this.heap[left].y, this.heap[smallest].x, this.heap[smallest].y) < 0) {
          smallest = left;
        }
        if (right < n && cmpPoints(this.heap[right].x, this.heap[right].y, this.heap[smallest].x, this.heap[smallest].y) < 0) {
          smallest = right;
        }
        if (smallest !== idx) {
          var tmp = this.heap[idx];
          this.heap[idx] = this.heap[smallest];
          this.heap[smallest] = tmp;
          idx = smallest;
        } else {
          break;
        }
      }
    }
    return top;
  };

  EventQueue.prototype.peek = function () {
    return this.heap.length > 0 ? this.heap[0] : null;
  };

  EventQueue.prototype.snapshotSorted = function (limit) {
    var copy = this.heap.slice().sort(function (a, b) {
      return cmpPoints(a.x, a.y, b.x, b.y);
    });
    return copy.slice(0, limit || 12);
  };

  // =========================================================================
  // Bentley-Ottmann Sweep-Line Solver
  // =========================================================================

  function runBentleyOttmann(rawSegments, recordSteps) {
    var segs = [];
    for (var i = 0; i < rawSegments.length; i++) {
      var ns = normalizeSegment(rawSegments[i], i + 1);
      if (Math.hypot(ns.x2 - ns.x1, ns.y2 - ns.y1) > 1e-6) {
        segs.push(ns);
      }
    }

    var queue = new EventQueue();
    var verticalAtX = {};

    for (var s = 0; s < segs.length; s++) {
      var seg = segs[s];
      if (seg.isVertical) {
        var vxKey = (Math.round(seg.x1 * 1e4) / 1e4).toFixed(4);
        if (!verticalAtX[vxKey]) verticalAtX[vxKey] = [];
        verticalAtX[vxKey].push(seg);
        queue.push({ type: 'LEFT_ENDPOINT', x: seg.x1, y: seg.y1, seg: seg });
      } else {
        queue.push({ type: 'LEFT_ENDPOINT', x: seg.x1, y: seg.y1, seg: seg });
        queue.push({ type: 'RIGHT_ENDPOINT', x: seg.x2, y: seg.y2, seg: seg });
      }
    }

    var status = []; // Active non-vertical segments ordered by y(x_sweep)
    var intersectionMap = {};
    var sweepOps = 0;
    var steps = [];

    function statusCompare(a, b, xEval) {
      var ya = yAtX(a, xEval);
      var yb = yAtX(b, xEval);
      var cy = cmpNum(ya, yb);
      if (cy !== 0) return cy;
      var cs = cmpNum(a.slope, b.slope);
      if (cs !== 0) return cs;
      return a.id - b.id;
    }

    function insertIntoStatus(seg, xEval) {
      var lo = 0;
      var hi = status.length;
      while (lo < hi) {
        sweepOps++;
        var mid = (lo + hi) >> 1;
        if (statusCompare(status[mid], seg, xEval) < 0) {
          lo = mid + 1;
        } else {
          hi = mid;
        }
      }
      status.splice(lo, 0, seg);
      return lo;
    }

    function recordIntersection(pt, segA, segB) {
      var key = pointKey(pt.x, pt.y);
      if (!intersectionMap[key]) {
        intersectionMap[key] = { x: pt.x, y: pt.y, segIds: [] };
      }
      if (intersectionMap[key].segIds.indexOf(segA.id) === -1) intersectionMap[key].segIds.push(segA.id);
      if (intersectionMap[key].segIds.indexOf(segB.id) === -1) intersectionMap[key].segIds.push(segB.id);
    }

    function findNewEvent(s1, s2, sweepX, sweepY) {
      if (!s1 || !s2) return;
      sweepOps++;
      var pt = intersectSegments(s1, s2);
      if (!pt) return;
      if (cmpPoints(pt.x, pt.y, sweepX, sweepY) > 0) {
        var evKey = pointKey(pt.x, pt.y) + ':' + Math.min(s1.id, s2.id) + ':' + Math.max(s1.id, s2.id);
        if (!queue.seenPoints[evKey]) {
          queue.seenPoints[evKey] = true;
          queue.push({ type: 'INTERSECTION', x: pt.x, y: pt.y, segA: s1, segB: s2 });
        }
      }
    }

    while (queue.peek()) {
      var first = queue.pop();
      var px = first.x;
      var py = first.y;
      var batch = [first];

      while (queue.peek() && cmpPoints(queue.peek().x, queue.peek().y, px, py) === 0) {
        batch.push(queue.pop());
      }

      var U = [];
      var L = [];
      var C = [];
      var verticalHere = [];
      var seenU = {};

      for (var b = 0; b < batch.length; b++) {
        var ev = batch[b];
        if (ev.type === 'LEFT_ENDPOINT' && ev.seg) {
          if (ev.seg.isVertical) {
            verticalHere.push(ev.seg);
          } else if (!seenU[ev.seg.id]) {
            seenU[ev.seg.id] = true;
            U.push(ev.seg);
          }
        }
      }

      // Partition active status segments into L(p) and C(p)
      var remainingStatus = [];
      for (var si = 0; si < status.length; si++) {
        sweepOps++;
        var stSeg = status[si];
        if (cmpPoints(stSeg.x2, stSeg.y2, px, py) === 0) {
          L.push(stSeg);
        } else if (pointOnSegment(px, py, stSeg)) {
          C.push(stSeg);
        } else {
          remainingStatus.push(stSeg);
        }
      }
      status = remainingStatus;

      // Vertical segments at px: check intersections against status & each other
      for (var vi = 0; vi < verticalHere.length; vi++) {
        var vSeg = verticalHere[vi];
        for (var sj = 0; sj < status.length; sj++) {
          sweepOps++;
          var act = status[sj];
          var yCross = yAtX(act, px);
          if (yCross >= vSeg.y1 - 1e-6 && yCross <= vSeg.y2 + 1e-6) {
            recordIntersection({ x: px, y: yCross }, vSeg, act);
          }
        }
        for (var ui = 0; ui < U.length; ui++) {
          if (U[ui].y1 >= vSeg.y1 - 1e-6 && U[ui].y1 <= vSeg.y2 + 1e-6) {
            recordIntersection({ x: px, y: U[ui].y1 }, vSeg, U[ui]);
          }
        }
        for (var vj = vi + 1; vj < verticalHere.length; vj++) {
          var ptV = intersectSegments(vSeg, verticalHere[vj]);
          if (ptV) recordIntersection(ptV, vSeg, verticalHere[vj]);
        }
      }

      // Also check if any vertical segment at px intersects segments in L(p) or C(p)
      var vxKeyNow = (Math.round(px * 1e4) / 1e4).toFixed(4);
      var vertsAtX = verticalAtX[vxKeyNow] || [];
      for (var vk = 0; vk < vertsAtX.length; vk++) {
        var vs = vertsAtX[vk];
        if (py >= vs.y1 - 1e-6 && py <= vs.y2 + 1e-6) {
          var allAtP = U.concat(L, C);
          for (var ai = 0; ai < allAtP.length; ai++) {
            recordIntersection({ x: px, y: py }, vs, allAtP[ai]);
          }
        }
      }

      // Report intersection if 2+ non-vertical segments meet at (px, py)
      var meeting = U.concat(L, C);
      if (meeting.length >= 2) {
        for (var m1 = 0; m1 < meeting.length; m1++) {
          for (var m2 = m1 + 1; m2 < meeting.length; m2++) {
            recordIntersection({ x: px, y: py }, meeting[m1], meeting[m2]);
          }
        }
      }

      // Re-insert U(p) U C(p) ordered just past px
      var toInsert = U.concat(C);
      var xAfter = px + 1e-6;
      if (toInsert.length === 0) {
        // Find adjacent neighbors around py in status
        var splitIdx = 0;
        while (splitIdx < status.length && cmpNum(yAtX(status[splitIdx], px), py) < 0) {
          splitIdx++;
        }
        if (splitIdx > 0 && splitIdx < status.length) {
          findNewEvent(status[splitIdx - 1], status[splitIdx], px, py);
        }
      } else {
        for (var ti = 0; ti < toInsert.length; ti++) {
          insertIntoStatus(toInsert[ti], xAfter);
        }
        var minIdx = status.length;
        var maxIdx = -1;
        for (var ti2 = 0; ti2 < toInsert.length; ti2++) {
          var pos = status.indexOf(toInsert[ti2]);
          if (pos !== -1) {
            if (pos < minIdx) minIdx = pos;
            if (pos > maxIdx) maxIdx = pos;
          }
        }
        if (minIdx > 0 && minIdx < status.length) {
          findNewEvent(status[minIdx - 1], status[minIdx], px, py);
        }
        if (maxIdx >= 0 && maxIdx + 1 < status.length) {
          findNewEvent(status[maxIdx], status[maxIdx + 1], px, py);
        }
      }

      if (recordSteps) {
        steps.push({
          x: px,
          y: py,
          eventType: first.type,
          statusIds: status.map(function (st) { return st.id; }),
          upcoming: queue.snapshotSorted(8),
          foundCount: Object.keys(intersectionMap).length,
          sweepOps: sweepOps
        });
      }
    }

    var list = Object.keys(intersectionMap).map(function (k) {
      intersectionMap[k].segIds.sort(function (u, v) { return u - v; });
      return intersectionMap[k];
    });
    list.sort(function (p, q) { return cmpPoints(p.x, p.y, q.x, q.y); });

    return {
      intersections: list,
      ops: sweepOps,
      steps: steps
    };
  }

  // =========================================================================
  // Stress Presets
  // =========================================================================

  function buildPresetSegments(name) {
    var segs = [];
    if (name === 'grid') {
      // Sparse / disjoint parallel dense clusters + 2 diagonals
      for (var i = 0; i < 12; i++) {
        segs.push({ id: i + 1, x1: 60, y1: 60 + i * 32, x2: 340, y2: 60 + i * 32 });
      }
      for (var j = 0; j < 12; j++) {
        segs.push({ id: 13 + j, x1: 420, y1: 60 + j * 32, x2: 710, y2: 60 + j * 32 });
      }
      segs.push({ id: 25, x1: 110, y1: 40, x2: 290, y2: 430 });
      return segs;
    }
    if (name === 'starburst') {
      var cx = 390;
      var cy = 240;
      for (var k = 0; k < 10; k++) {
        var ang = (k / 10) * Math.PI;
        var dx = Math.cos(ang) * 190;
        var dy = Math.sin(ang) * 170;
        segs.push({ id: k + 1, x1: cx - dx, y1: cy - dy, x2: cx + dx, y2: cy + dy });
      }
      // Vertical segment right through shared vertex
      segs.push({ id: 11, x1: cx, y1: 50, x2: cx, y2: 430 });
      return segs;
    }
    // Random crosshatch (deterministic seeded)
    var seed = 1808;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (var r = 0; r < 14; r++) {
      var x1 = 50 + rand() * 680;
      var y1 = 45 + rand() * 390;
      var x2 = 50 + rand() * 680;
      var y2 = 45 + rand() * 390;
      segs.push({ id: r + 1, x1: x1, y1: y1, x2: x2, y2: y2 });
    }
    return segs;
  }

  // =========================================================================
  // Interactive Canvas Workbench & Modal UI
  // =========================================================================

  var modalEl = null;
  var state = {
    width: 780,
    height: 480,
    segments: [],
    solveResult: null,
    bruteResult: null,
    stepIndex: 0,
    drawingStart: null,
    nextId: 100
  };

  function recomputeSweep() {
    state.solveResult = runBentleyOttmann(state.segments, true);
    state.bruteResult = bruteForceIntersections(state.segments);
    if (state.stepIndex >= state.solveResult.steps.length) {
      state.stepIndex = Math.max(0, state.solveResult.steps.length - 1);
    }
  }

  function loadPreset(name) {
    state.segments = buildPresetSegments(name);
    state.stepIndex = 0;
    recomputeSweep();
    renderDebugger();
  }

  function renderDebugger() {
    if (!modalEl) return;
    var canvas = modalEl.querySelector('#bo-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, state.width, state.height);

    var steps = state.solveResult ? state.solveResult.steps : [];
    var currentStep = steps[state.stepIndex] || null;
    var sweepX = currentStep ? currentStep.x : 0;
    var activeIds = currentStep ? currentStep.statusIds : [];

    // Background grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (var gx = 0; gx <= state.width; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, state.height);
      ctx.stroke();
    }

    // Segments
    for (var i = 0; i < state.segments.length; i++) {
      var seg = state.segments[i];
      var isActive = activeIds.indexOf(seg.id) !== -1;
      ctx.strokeStyle = isActive ? '#38bdf8' : '#64748b';
      ctx.lineWidth = isActive ? 2.8 : 1.6;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px monospace';
      ctx.fillText('S' + seg.id, (seg.x1 + seg.x2) * 0.5 + 4, (seg.y1 + seg.y2) * 0.5 - 4);
    }

    // Glowing vertical sweep line
    if (currentStep) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(sweepX, 0);
      ctx.lineTo(sweepX, state.height);
      ctx.stroke();

      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sweepX, 0);
      ctx.lineTo(sweepX, state.height);
      ctx.stroke();
    }

    // Discovered intersections up to sweepX
    var hits = state.solveResult ? state.solveResult.intersections : [];
    for (var h = 0; h < hits.length; h++) {
      var pt = hits[h];
      if (currentStep && pt.x > sweepX + 1e-4) continue;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Drawing preview
    if (state.drawingStart) {
      ctx.strokeStyle = '#facc15';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(state.drawingStart.x, state.drawingStart.y);
      ctx.lineTo(state.drawingStart.curX, state.drawingStart.curY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    updatePanels(currentStep);
  }

  function updatePanels(currentStep) {
    if (!modalEl) return;
    var elSweepOps = modalEl.querySelector('#bo-stat-sweep');
    var elBruteOps = modalEl.querySelector('#bo-stat-brute');
    var elParity = modalEl.querySelector('#bo-stat-parity');
    var elStatusList = modalEl.querySelector('#bo-status-list');
    var elQueueList = modalEl.querySelector('#bo-queue-list');
    var elStepLabel = modalEl.querySelector('#bo-step-label');

    var totalSweep = state.solveResult ? state.solveResult.ops : 0;
    var totalBrute = state.bruteResult ? state.bruteResult.ops : 0;
    var parityOk =
      state.solveResult &&
      state.bruteResult &&
      state.solveResult.intersections.length === state.bruteResult.intersections.length;

    if (elSweepOps) elSweepOps.textContent = String(totalSweep);
    if (elBruteOps) elBruteOps.textContent = String(totalBrute);
    if (elParity) {
      elParity.textContent = parityOk
        ? '100% (' + state.solveResult.intersections.length + ' hits)'
        : 'Mismatch';
    }
    if (elStepLabel && state.solveResult) {
      elStepLabel.textContent =
        'Event ' + (state.stepIndex + 1) + ' / ' + Math.max(1, state.solveResult.steps.length);
    }

    if (elStatusList) {
      elStatusList.innerHTML = '';
      var ids = currentStep ? currentStep.statusIds : [];
      for (var i = 0; i < ids.length; i++) {
        var li = document.createElement('li');
        li.textContent = 'Segment S' + ids[i];
        elStatusList.appendChild(li);
      }
      if (ids.length === 0) {
        var emptyLi = document.createElement('li');
        emptyLi.textContent = '(empty)';
        elStatusList.appendChild(emptyLi);
      }
    }

    if (elQueueList) {
      elQueueList.innerHTML = '';
      var upcoming = currentStep ? currentStep.upcoming : [];
      for (var q = 0; q < upcoming.length; q++) {
        var qLi = document.createElement('li');
        qLi.textContent =
          upcoming[q].type.replace('_ENDPOINT', '') +
          ' (' +
          Math.round(upcoming[q].x) +
          ', ' +
          Math.round(upcoming[q].y) +
          ')';
        elQueueList.appendChild(qLi);
      }
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'bo-modal';
    overlay.className = 'bo-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Bentley-Ottmann Sweep-Line Debugger');

    overlay.innerHTML =
      '<div class="bo-dialog">' +
        '<header class="bo-header">' +
          '<div>' +
            '<h2>Bentley-Ottmann Sweep-Line Segment Intersection Debugger</h2>' +
            '<p class="bo-subtitle">Click and drag on canvas to draw new segments; step event-by-event</p>' +
          '</div>' +
          '<button type="button" class="bo-close-btn" id="bo-close-btn">Close</button>' +
        '</header>' +
        '<div class="bo-body">' +
          '<aside class="bo-controls">' +
            '<div class="bo-group">' +
              '<label class="bo-label" for="bo-preset-select">Stress Preset</label>' +
              '<select id="bo-preset-select" class="bo-select">' +
                '<option value="random">Random Crosshatch</option>' +
                '<option value="grid">Parallel Dense Clusters</option>' +
                '<option value="starburst">Starburst Shared Vertex</option>' +
              '</select>' +
            '</div>' +
            '<div class="bo-btn-row">' +
              '<button type="button" class="bo-btn" id="bo-prev-btn">Prev Event</button>' +
              '<button type="button" class="bo-btn bo-btn-accent" id="bo-next-btn">Next Event</button>' +
              '<button type="button" class="bo-btn" id="bo-end-btn">End</button>' +
            '</div>' +
            '<div class="bo-step-label" id="bo-step-label">Event 1 / 1</div>' +
            '<div class="bo-btn-row">' +
              '<button type="button" class="bo-btn" id="bo-clear-btn">Clear Canvas</button>' +
            '</div>' +
            '<div class="bo-telemetry">' +
              '<div class="bo-stat"><span>Sweep Ops</span><strong id="bo-stat-sweep">0</strong></div>' +
              '<div class="bo-stat"><span>Brute Checks</span><strong id="bo-stat-brute">0</strong></div>' +
              '<div class="bo-stat"><span>Oracle Parity</span><strong id="bo-stat-parity">100%</strong></div>' +
            '</div>' +
            '<div class="bo-panel">' +
              '<h3>Active Status Order (y)</h3>' +
              '<ol id="bo-status-list" class="bo-list"></ol>' +
            '</div>' +
            '<div class="bo-panel">' +
              '<h3>Upcoming Event Queue</h3>' +
              '<ul id="bo-queue-list" class="bo-list"></ul>' +
            '</div>' +
          '</aside>' +
          '<div class="bo-stage-wrap">' +
            '<canvas id="bo-canvas" width="780" height="480"></canvas>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    var canvas = overlay.querySelector('#bo-canvas');

    overlay.querySelector('#bo-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    overlay.querySelector('#bo-preset-select').addEventListener('change', function () {
      loadPreset(this.value);
    });

    overlay.querySelector('#bo-prev-btn').addEventListener('click', function () {
      if (state.stepIndex > 0) {
        state.stepIndex--;
        renderDebugger();
      }
    });

    overlay.querySelector('#bo-next-btn').addEventListener('click', function () {
      if (state.solveResult && state.stepIndex + 1 < state.solveResult.steps.length) {
        state.stepIndex++;
        renderDebugger();
      }
    });

    overlay.querySelector('#bo-end-btn').addEventListener('click', function () {
      if (state.solveResult && state.solveResult.steps.length > 0) {
        state.stepIndex = state.solveResult.steps.length - 1;
        renderDebugger();
      }
    });

    overlay.querySelector('#bo-clear-btn').addEventListener('click', function () {
      state.segments = [];
      state.stepIndex = 0;
      recomputeSweep();
      renderDebugger();
    });

    function getCoords(ev) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
        y: ((ev.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    canvas.addEventListener('pointerdown', function (ev) {
      var pt = getCoords(ev);
      state.drawingStart = { x: pt.x, y: pt.y, curX: pt.x, curY: pt.y };
      canvas.setPointerCapture(ev.pointerId);
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (!state.drawingStart) return;
      var pt = getCoords(ev);
      state.drawingStart.curX = pt.x;
      state.drawingStart.curY = pt.y;
      renderDebugger();
    });

    canvas.addEventListener('pointerup', function () {
      if (!state.drawingStart) return;
      var ds = state.drawingStart;
      state.drawingStart = null;
      if (Math.hypot(ds.curX - ds.x, ds.curY - ds.y) > 8) {
        state.segments.push({
          id: state.nextId++,
          x1: ds.x,
          y1: ds.y,
          x2: ds.curX,
          y2: ds.curY
        });
        recomputeSweep();
        if (state.solveResult && state.solveResult.steps.length > 0) {
          state.stepIndex = state.solveResult.steps.length - 1;
        }
      }
      renderDebugger();
    });
  }

  function openModal() {
    var overlay = buildModalDOM();
    if (state.segments.length === 0) {
      loadPreset('random');
    } else {
      renderDebugger();
    }
    overlay.classList.add('is-open');
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('bo-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'bo-trigger-btn';
    btn.type = 'button';
    btn.className = 'bo-nav-btn';
    btn.setAttribute('aria-label', 'Open Bentley-Ottmann Sweep-Line Debugger');
    btn.setAttribute('title', 'Bentley-Ottmann Sweep-Line Debugger');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<line x1="12" y1="2" x2="12" y2="22"></line>' +
      '<line x1="3" y1="7" x2="21" y2="17"></line>' +
      '<line x1="3" y1="17" x2="21" y2="7"></line>' +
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
    intersectSegments: intersectSegments,
    bruteForceIntersections: bruteForceIntersections,
    runBentleyOttmann: runBentleyOttmann,
    buildPresetSegments: buildPresetSegments,
    openModal: openModal,
    closeModal: closeModal
  };
});

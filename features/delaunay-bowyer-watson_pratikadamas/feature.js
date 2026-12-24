/**
 * ArcadeVerse - Bowyer-Watson Delaunay Triangulation & Circumcircle Step-by-Step Debugger
 * Architectural Implementation for Issue #1806
 *
 * - Incremental Bowyer-Watson Delaunay Triangulation with exact determinant circumcircle
 *   predicate (inCircumcircle), super-triangle initialization & cleanup, bad-triangle
 *   cavity detection, polygon boundary extraction, and dual Voronoi edge extraction.
 * - Sub-Step Animator inspecting Phase 1 (Violated Circumcircles), Phase 2 (Polygonal Cavity),
 *   and Phase 3 (Fan Re-Triangulate Cavity) with live point insertion & dragging.
 * - 100% Pure Vanilla JS / 2D Canvas; zero external geometry libraries, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDelaunayBowyerWatson = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function orient2d(a, b, c) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  }

  function computeCircumcircle(a, b, c) {
    var d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
    if (Math.abs(d) < 1e-9) return null;

    var aSq = a.x * a.x + a.y * a.y;
    var bSq = b.x * b.x + b.y * b.y;
    var cSq = c.x * c.x + c.y * c.y;

    var ux = (aSq * (b.y - c.y) + bSq * (c.y - a.y) + cSq * (a.y - b.y)) / d;
    var uy = (aSq * (c.x - b.x) + bSq * (a.x - c.x) + cSq * (b.x - a.x)) / d;
    var dx = a.x - ux;
    var dy = a.y - uy;
    var rSq = dx * dx + dy * dy;

    return { x: ux, y: uy, rSq: rSq, r: Math.sqrt(rSq) };
  }

  /**
   * Exact determinant test: returns true if point p lies strictly inside circumcircle(a, b, c).
   */
  function inCircumcircle(p, a, b, c) {
    var ax = a.x - p.x;
    var ay = a.y - p.y;
    var bx = b.x - p.x;
    var by = b.y - p.y;
    var cx = c.x - p.x;
    var cy = c.y - p.y;

    var det =
      (ax * ax + ay * ay) * (bx * cy - cx * by) -
      (bx * bx + by * by) * (ax * cy - cx * ay) +
      (cx * cx + cy * cy) * (ax * by - bx * ay);

    var ori = orient2d(a, b, c);
    if (ori < 0) det = -det;
    return det > 1e-6;
  }

  function makeTriangle(a, b, c) {
    if (orient2d(a, b, c) < 0) {
      var tmp = b;
      b = c;
      c = tmp;
    }
    return {
      a: a,
      b: b,
      c: c,
      circumcircle: computeCircumcircle(a, b, c)
    };
  }

  function edgeKey(u, v) {
    return u.id < v.id ? u.id + ':' + v.id : v.id + ':' + u.id;
  }

  function cloneTriangles(list) {
    return list.slice();
  }

  /**
   * Runs Bowyer-Watson incremental Delaunay triangulation.
   * Returns { vertices, triangles, voronoiEdges, steps, stats }.
   */
  function triangulateBowyerWatson(rawPoints, recordSteps) {
    var pts = [];
    for (var i = 0; i < rawPoints.length; i++) {
      var rp = rawPoints[i];
      var dup = false;
      for (var j = 0; j < pts.length; j++) {
        if (Math.hypot(pts[j].x - rp.x, pts[j].y - rp.y) < 1e-5) {
          dup = true;
          break;
        }
      }
      if (!dup) {
        pts.push({ id: pts.length, x: rp.x, y: rp.y, isSuper: false });
      }
    }

    if (pts.length < 3) {
      return {
        vertices: pts,
        triangles: [],
        voronoiEdges: [],
        steps: [],
        stats: computeMeshStats(pts, [])
      };
    }

    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var k = 0; k < pts.length; k++) {
      if (pts[k].x < minX) minX = pts[k].x;
      if (pts[k].y < minY) minY = pts[k].y;
      if (pts[k].x > maxX) maxX = pts[k].x;
      if (pts[k].y > maxY) maxY = pts[k].y;
    }
    var dx = Math.max(maxX - minX, 100);
    var dy = Math.max(maxY - minY, 100);
    var dMax = Math.max(dx, dy);
    var midX = (minX + maxX) * 0.5;
    var midY = (minY + maxY) * 0.5;

    var st0 = { id: -1, x: midX - 20 * dMax, y: midY - dMax, isSuper: true };
    var st1 = { id: -2, x: midX, y: midY + 20 * dMax, isSuper: true };
    var st2 = { id: -3, x: midX + 20 * dMax, y: midY - dMax, isSuper: true };

    var triangles = [makeTriangle(st0, st1, st2)];
    var steps = [];

    for (var pIdx = 0; pIdx < pts.length; pIdx++) {
      var p = pts[pIdx];
      var badTriangles = [];
      var goodTriangles = [];

      for (var tIdx = 0; tIdx < triangles.length; tIdx++) {
        var tri = triangles[tIdx];
        if (inCircumcircle(p, tri.a, tri.b, tri.c)) {
          badTriangles.push(tri);
        } else {
          goodTriangles.push(tri);
        }
      }

      if (recordSteps) {
        steps.push({
          phase: 1,
          label: 'Phase 1: Violated Circumcircles (Point ' + (pIdx + 1) + ')',
          point: p,
          triangles: cloneTriangles(triangles),
          badTriangles: cloneTriangles(badTriangles),
          cavityEdges: []
        });
      }

      // Extract polygonal cavity boundary edges
      var edgeCounts = {};
      var edgeLookup = {};
      for (var b = 0; b < badTriangles.length; b++) {
        var bt = badTriangles[b];
        var edges = [
          [bt.a, bt.b],
          [bt.b, bt.c],
          [bt.c, bt.a]
        ];
        for (var e = 0; e < 3; e++) {
          var key = edgeKey(edges[e][0], edges[e][1]);
          edgeCounts[key] = (edgeCounts[key] || 0) + 1;
          edgeLookup[key] = edges[e];
        }
      }

      var cavityEdges = [];
      var keys = Object.keys(edgeCounts);
      for (var ek = 0; ek < keys.length; ek++) {
        if (edgeCounts[keys[ek]] === 1) {
          cavityEdges.push(edgeLookup[keys[ek]]);
        }
      }

      if (recordSteps) {
        steps.push({
          phase: 2,
          label: 'Phase 2: Carve Polygonal Cavity (Point ' + (pIdx + 1) + ')',
          point: p,
          triangles: cloneTriangles(goodTriangles),
          badTriangles: [],
          cavityEdges: cavityEdges.slice()
        });
      }

      // Fan re-triangulate cavity
      triangles = goodTriangles;
      for (var ce = 0; ce < cavityEdges.length; ce++) {
        var ed = cavityEdges[ce];
        triangles.push(makeTriangle(ed[0], ed[1], p));
      }

      if (recordSteps) {
        steps.push({
          phase: 3,
          label: 'Phase 3: Fan Re-Triangulate Cavity (Point ' + (pIdx + 1) + ')',
          point: p,
          triangles: cloneTriangles(triangles),
          badTriangles: [],
          cavityEdges: cavityEdges.slice()
        });
      }
    }

    // Remove triangles connected to super-triangle vertices
    var finalTriangles = [];
    for (var ft = 0; ft < triangles.length; ft++) {
      var tr = triangles[ft];
      if (!tr.a.isSuper && !tr.b.isSuper && !tr.c.isSuper) {
        finalTriangles.push(tr);
      }
    }

    var voronoiEdges = extractVoronoiEdges(finalTriangles);
    var stats = computeMeshStats(pts, finalTriangles);

    return {
      vertices: pts,
      triangles: finalTriangles,
      voronoiEdges: voronoiEdges,
      steps: steps,
      stats: stats
    };
  }

  function extractVoronoiEdges(triangles) {
    var edgeToTris = {};
    for (var i = 0; i < triangles.length; i++) {
      var t = triangles[i];
      var edges = [
        [t.a, t.b],
        [t.b, t.c],
        [t.c, t.a]
      ];
      for (var e = 0; e < 3; e++) {
        var key = edgeKey(edges[e][0], edges[e][1]);
        if (!edgeToTris[key]) edgeToTris[key] = [];
        edgeToTris[key].push(t);
      }
    }

    var vEdges = [];
    var keys = Object.keys(edgeToTris);
    for (var k = 0; k < keys.length; k++) {
      var adj = edgeToTris[keys[k]];
      if (adj.length === 2 && adj[0].circumcircle && adj[1].circumcircle) {
        vEdges.push({
          x1: adj[0].circumcircle.x,
          y1: adj[0].circumcircle.y,
          x2: adj[1].circumcircle.x,
          y2: adj[1].circumcircle.y
        });
      }
    }
    return vEdges;
  }

  function triangleMinAngleDeg(t) {
    var ab = Math.hypot(t.b.x - t.a.x, t.b.y - t.a.y);
    var bc = Math.hypot(t.c.x - t.b.x, t.c.y - t.b.y);
    var ca = Math.hypot(t.a.x - t.c.x, t.a.y - t.c.y);
    if (ab < 1e-9 || bc < 1e-9 || ca < 1e-9) return 0;

    function angle(opp, s1, s2) {
      var cosA = (s1 * s1 + s2 * s2 - opp * opp) / (2 * s1 * s2);
      cosA = Math.max(-1, Math.min(1, cosA));
      return (Math.acos(cosA) * 180) / Math.PI;
    }

    return Math.min(angle(bc, ab, ca), angle(ca, ab, bc), angle(ab, bc, ca));
  }

  function computeMeshStats(vertices, triangles) {
    var uniqueEdges = {};
    var minAngle = triangles.length > 0 ? 180 : 0;

    for (var i = 0; i < triangles.length; i++) {
      var t = triangles[i];
      uniqueEdges[edgeKey(t.a, t.b)] = true;
      uniqueEdges[edgeKey(t.b, t.c)] = true;
      uniqueEdges[edgeKey(t.c, t.a)] = true;
      var ma = triangleMinAngleDeg(t);
      if (ma < minAngle) minAngle = ma;
    }

    var V = vertices.length;
    var E = Object.keys(uniqueEdges).length;
    var F = triangles.length;
    return {
      vertices: V,
      edges: E,
      triangles: F,
      eulerCharacteristic: V - E + F,
      minAngleDeg: minAngle
    };
  }

  // =========================================================================
  // Presets & Interactive Canvas Studio
  // =========================================================================

  function generatePresetPoints(name) {
    var pts = [];
    if (name === 'grid') {
      for (var gy = 0; gy < 4; gy++) {
        for (var gx = 0; gx < 5; gx++) {
          pts.push({ x: 150 + gx * 120, y: 90 + gy * 100 });
        }
      }
      return pts;
    }
    if (name === 'poisson') {
      for (var i = 0; i < 18; i++) {
        var r = 45 + Math.sqrt(i + 0.5) * 44;
        var a = i * 2.3999632;
        pts.push({ x: 390 + Math.cos(a) * r, y: 240 + Math.sin(a) * r });
      }
      return pts;
    }
    // Random seeded cloud
    var seed = 1806;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (var k = 0; k < 16; k++) {
      pts.push({
        x: Math.round(90 + rand() * 600),
        y: Math.round(60 + rand() * 360)
      });
    }
    return pts;
  }

  var modalEl = null;
  var autoPlayId = null;
  var state = {
    width: 780,
    height: 480,
    points: [],
    result: null,
    stepIndex: -1, // -1 = full completed triangulation
    showCircles: true,
    showCenters: true,
    showVoronoi: true,
    dragIndex: -1,
    didDrag: false
  };

  function recompute(keepComplete) {
    state.result = triangulateBowyerWatson(state.points, true);
    if (keepComplete || state.stepIndex < 0) {
      state.stepIndex = -1;
    } else if (state.stepIndex >= state.result.steps.length) {
      state.stepIndex = state.result.steps.length - 1;
    }
    renderCanvas();
  }

  function renderCanvas() {
    if (!modalEl) return;
    var canvas = modalEl.querySelector('#bw-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, state.width, state.height);

    var res = state.result;
    if (!res) return;

    var isStepping = state.stepIndex >= 0 && state.stepIndex < res.steps.length;
    var step = isStepping ? res.steps[state.stepIndex] : null;
    var tris = step ? step.triangles : res.triangles;

    // Dual Voronoi edges (only on final completed view)
    if (!isStepping && state.showVoronoi) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      for (var v = 0; v < res.voronoiEdges.length; v++) {
        var ve = res.voronoiEdges[v];
        ctx.beginPath();
        ctx.moveTo(ve.x1, ve.y1);
        ctx.lineTo(ve.x2, ve.y2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Triangles
    for (var i = 0; i < tris.length; i++) {
      var t = tris[i];
      var isBad = step && step.badTriangles.indexOf(t) !== -1;

      ctx.beginPath();
      ctx.moveTo(t.a.x, t.a.y);
      ctx.lineTo(t.b.x, t.b.y);
      ctx.lineTo(t.c.x, t.c.y);
      ctx.closePath();

      if (isBad) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
        ctx.fill();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2;
      } else {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 1.4;
      }
      ctx.stroke();

      if (t.circumcircle && (!t.a.isSuper && !t.b.isSuper && !t.c.isSuper || isBad)) {
        if (state.showCircles && (isBad || !isStepping)) {
          ctx.beginPath();
          ctx.arc(t.circumcircle.x, t.circumcircle.y, t.circumcircle.r, 0, Math.PI * 2);
          ctx.strokeStyle = isBad
            ? 'rgba(244, 63, 94, 0.75)'
            : 'rgba(148, 163, 184, 0.16)';
          ctx.lineWidth = isBad ? 1.5 : 1;
          ctx.stroke();
        }
        if (state.showCenters && !isStepping) {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(t.circumcircle.x - 2, t.circumcircle.y - 2, 4, 4);
        }
      }
    }

    // Cavity boundary edges
    if (step && step.cavityEdges.length > 0) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.6;
      for (var ce = 0; ce < step.cavityEdges.length; ce++) {
        var ed = step.cavityEdges[ce];
        ctx.beginPath();
        ctx.moveTo(ed[0].x, ed[0].y);
        ctx.lineTo(ed[1].x, ed[1].y);
        ctx.stroke();
      }
    }

    // Points
    for (var p = 0; p < state.points.length; p++) {
      var pt = state.points[p];
      var isCurrent = step && step.point && Math.hypot(step.point.x - pt.x, step.point.y - pt.y) < 1e-4;
      ctx.fillStyle = isCurrent ? '#f43f5e' : '#e2e8f0';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isCurrent ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
    }

    updateStatsUI(res.stats, step);
  }

  function updateStatsUI(stats, step) {
    if (!modalEl) return;
    modalEl.querySelector('#bw-stat-verts').textContent = String(stats.vertices);
    modalEl.querySelector('#bw-stat-tris').textContent = String(stats.triangles);
    modalEl.querySelector('#bw-stat-angle').textContent = stats.minAngleDeg.toFixed(1) + ' deg';
    modalEl.querySelector('#bw-stat-euler').textContent = String(stats.eulerCharacteristic);
    modalEl.querySelector('#bw-phase-label').textContent = step
      ? step.label
      : 'Completed Mesh (Click to insert, drag to move)';
  }

  function stopAutoPlay() {
    if (autoPlayId && typeof window !== 'undefined') {
      window.clearInterval(autoPlayId);
      autoPlayId = null;
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'bw-modal';
    overlay.className = 'bw-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Bowyer-Watson Delaunay Triangulation Debugger');

    overlay.innerHTML =
      '<div class="bw-dialog">' +
        '<header class="bw-header">' +
          '<div>' +
            '<h2>Bowyer-Watson Delaunay Triangulation & Circumcircle Debugger</h2>' +
            '<p class="bw-subtitle" id="bw-phase-label">Completed Mesh (Click to insert, drag to move)</p>' +
          '</div>' +
          '<button type="button" class="bw-close-btn" id="bw-close-btn">Close</button>' +
        '</header>' +
        '<div class="bw-body">' +
          '<aside class="bw-controls">' +
            '<div class="bw-group">' +
              '<label class="bw-label" for="bw-preset-select">Point Cloud Preset</label>' +
              '<select id="bw-preset-select" class="bw-select">' +
                '<option value="random">Random Cloud</option>' +
                '<option value="grid">Uniform Grid (Cocircular)</option>' +
                '<option value="poisson">Sunflower Spiral</option>' +
              '</select>' +
            '</div>' +
            '<div class="bw-group">' +
              '<label class="bw-label">Sub-Step Animator</label>' +
              '<div class="bw-btn-row">' +
                '<button type="button" class="bw-btn" id="bw-step-start">Start</button>' +
                '<button type="button" class="bw-btn bw-btn-accent" id="bw-step-next">Step +</button>' +
                '<button type="button" class="bw-btn" id="bw-autoplay-btn">Auto</button>' +
                '<button type="button" class="bw-btn" id="bw-finish-btn">Done</button>' +
              '</div>' +
            '</div>' +
            '<div class="bw-group bw-toggles">' +
              '<label class="bw-check"><input type="checkbox" id="bw-chk-circles" checked> Empty Circumcircles</label>' +
              '<label class="bw-check"><input type="checkbox" id="bw-chk-centers" checked> Circumcenters</label>' +
              '<label class="bw-check"><input type="checkbox" id="bw-chk-voronoi" checked> Dual Voronoi Edges</label>' +
            '</div>' +
            '<div class="bw-btn-row">' +
              '<button type="button" class="bw-btn" id="bw-clear-btn">Clear Points</button>' +
            '</div>' +
            '<div class="bw-telemetry">' +
              '<div class="bw-stat"><span>Vertices</span><strong id="bw-stat-verts">0</strong></div>' +
              '<div class="bw-stat"><span>Triangles</span><strong id="bw-stat-tris">0</strong></div>' +
              '<div class="bw-stat"><span>Min Angle</span><strong id="bw-stat-angle">0 deg</strong></div>' +
              '<div class="bw-stat"><span>V - E + F</span><strong id="bw-stat-euler">1</strong></div>' +
            '</div>' +
          '</aside>' +
          '<div class="bw-stage-wrap">' +
            '<canvas id="bw-canvas" width="780" height="480"></canvas>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    var canvas = overlay.querySelector('#bw-canvas');

    overlay.querySelector('#bw-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    overlay.querySelector('#bw-preset-select').addEventListener('change', function () {
      stopAutoPlay();
      state.points = generatePresetPoints(this.value);
      recompute(true);
    });

    overlay.querySelector('#bw-step-start').addEventListener('click', function () {
      stopAutoPlay();
      state.stepIndex = 0;
      renderCanvas();
    });

    overlay.querySelector('#bw-step-next').addEventListener('click', function () {
      stopAutoPlay();
      if (!state.result || state.result.steps.length === 0) return;
      if (state.stepIndex < 0) state.stepIndex = 0;
      else if (state.stepIndex + 1 < state.result.steps.length) state.stepIndex++;
      else state.stepIndex = -1;
      renderCanvas();
    });

    overlay.querySelector('#bw-finish-btn').addEventListener('click', function () {
      stopAutoPlay();
      state.stepIndex = -1;
      renderCanvas();
    });

    overlay.querySelector('#bw-autoplay-btn').addEventListener('click', function () {
      if (autoPlayId) {
        stopAutoPlay();
        return;
      }
      if (!state.result || state.result.steps.length === 0) return;
      if (state.stepIndex < 0) state.stepIndex = 0;
      autoPlayId = window.setInterval(function () {
        if (state.stepIndex + 1 < state.result.steps.length) {
          state.stepIndex++;
          renderCanvas();
        } else {
          state.stepIndex = -1;
          stopAutoPlay();
          renderCanvas();
        }
      }, 360);
    });

    overlay.querySelector('#bw-clear-btn').addEventListener('click', function () {
      stopAutoPlay();
      state.points = [];
      recompute(true);
    });

    overlay.querySelector('#bw-chk-circles').addEventListener('change', function () {
      state.showCircles = this.checked;
      renderCanvas();
    });
    overlay.querySelector('#bw-chk-centers').addEventListener('change', function () {
      state.showCenters = this.checked;
      renderCanvas();
    });
    overlay.querySelector('#bw-chk-voronoi').addEventListener('change', function () {
      state.showVoronoi = this.checked;
      renderCanvas();
    });

    function getCoords(ev) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
        y: ((ev.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    canvas.addEventListener('pointerdown', function (ev) {
      stopAutoPlay();
      var pt = getCoords(ev);
      state.dragIndex = -1;
      state.didDrag = false;
      for (var i = 0; i < state.points.length; i++) {
        if (Math.hypot(state.points[i].x - pt.x, state.points[i].y - pt.y) < 14) {
          state.dragIndex = i;
          canvas.setPointerCapture(ev.pointerId);
          break;
        }
      }
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (state.dragIndex < 0) return;
      state.didDrag = true;
      var pt = getCoords(ev);
      state.points[state.dragIndex].x = pt.x;
      state.points[state.dragIndex].y = pt.y;
      recompute(true);
    });

    canvas.addEventListener('pointerup', function (ev) {
      if (state.dragIndex < 0 && !state.didDrag) {
        var pt = getCoords(ev);
        state.points.push({ x: pt.x, y: pt.y });
        recompute(true);
      }
      state.dragIndex = -1;
    });
  }

  function openModal() {
    var overlay = buildModalDOM();
    if (state.points.length === 0) {
      state.points = generatePresetPoints('random');
    }
    recompute(true);
    overlay.classList.add('is-open');
  }

  function closeModal() {
    stopAutoPlay();
    if (modalEl) modalEl.classList.remove('is-open');
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('bw-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'bw-trigger-btn';
    btn.type = 'button';
    btn.className = 'bw-nav-btn';
    btn.setAttribute('aria-label', 'Open Bowyer-Watson Delaunay Debugger');
    btn.setAttribute('title', 'Delaunay Bowyer-Watson Debugger');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<polygon points="12 3 21 19 3 19"></polygon><circle cx="12" cy="13" r="8"></circle>' +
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
    orient2d: orient2d,
    computeCircumcircle: computeCircumcircle,
    inCircumcircle: inCircumcircle,
    triangulateBowyerWatson: triangulateBowyerWatson,
    extractVoronoiEdges: extractVoronoiEdges,
    computeMeshStats: computeMeshStats,
    generatePresetPoints: generatePresetPoints,
    openModal: openModal,
    closeModal: closeModal
  };
});

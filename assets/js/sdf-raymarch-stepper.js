/**
 * ArcadeVerse - Interactive 2D Signed Distance Field Raymarching Sphere-Trace Stepper & CSG Lab
 * Architectural Implementation for Issue #1809
 *
 * - Exact analytical 2D SDF primitives: Circle, Oriented Box, Capsule, Equilateral Triangle, Hexagon.
 * - CSG operators: Union, Intersection, Difference, and polynomial Smooth Minimum smin(a, b, k).
 * - Configurable Iso-Contour Distance Field Band Map (SDF < 0 interior vs concentric isolines).
 * - Interactive Ray Emitter with Sphere-Tracing March Circles, numerical surface normal gradient,
 *   and soft penumbra shadow ray (k * d / t).
 * - 100% Pure Vanilla JS / 2D Canvas; zero external math/WebGL libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSdfRaymarchStepper = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function rotatePoint(dx, dy, angleRad) {
    if (!angleRad) return { x: dx, y: dy };
    var c = Math.cos(-angleRad);
    var s = Math.sin(-angleRad);
    return {
      x: dx * c - dy * s,
      y: dx * s + dy * c
    };
  }

  // =========================================================================
  // Exact Analytical 2D SDF Primitives
  // =========================================================================

  function sdCircle(px, py, cx, cy, r) {
    var dx = px - cx;
    var dy = py - cy;
    return Math.sqrt(dx * dx + dy * dy) - r;
  }

  function sdOrientedBox(px, py, cx, cy, hw, hh, angle) {
    var local = rotatePoint(px - cx, py - cy, angle || 0);
    var dx = Math.abs(local.x) - hw;
    var dy = Math.abs(local.y) - hh;
    var outX = Math.max(dx, 0);
    var outY = Math.max(dy, 0);
    return Math.sqrt(outX * outX + outY * outY) + Math.min(Math.max(dx, dy), 0);
  }

  function sdCapsule(px, py, ax, ay, bx, by, r) {
    var pax = px - ax;
    var pay = py - ay;
    var bax = bx - ax;
    var bay = by - ay;
    var denom = bax * bax + bay * bay;
    var h = denom > 1e-9 ? clamp((pax * bax + pay * bay) / denom, 0, 1) : 0;
    var dx = pax - bax * h;
    var dy = pay - bay * h;
    return Math.sqrt(dx * dx + dy * dy) - r;
  }

  function sdEquilateralTriangle(px, py, cx, cy, r, angle) {
    var local = rotatePoint(px - cx, py - cy, angle || 0);
    var k = Math.sqrt(3.0);
    var x = Math.abs(local.x) - r;
    var y = local.y + r / k;
    if (x + k * y > 0) {
      var nx = (x - k * y) * 0.5;
      var ny = (-k * x - y) * 0.5;
      x = nx;
      y = ny;
    }
    x -= clamp(x, -2.0 * r, 0.0);
    return -Math.sqrt(x * x + y * y) * (y >= 0 ? 1 : -1);
  }

  function sdHexagon(px, py, cx, cy, r, angle) {
    var local = rotatePoint(px - cx, py - cy, angle || 0);
    var kx = -0.866025404;
    var ky = 0.5;
    var kz = 0.577350269;
    var x = Math.abs(local.x);
    var y = Math.abs(local.y);
    var dotK = kx * x + ky * y;
    var m = 2.0 * Math.min(dotK, 0.0);
    x -= m * kx;
    y -= m * ky;
    x -= clamp(x, -kz * r, kz * r);
    y -= r;
    return Math.sqrt(x * x + y * y) * (y >= 0 ? 1 : -1);
  }

  // =========================================================================
  // CSG Operators & Scene Evaluator
  // =========================================================================

  function opUnion(d1, d2) {
    return Math.min(d1, d2);
  }

  function opIntersection(d1, d2) {
    return Math.max(d1, d2);
  }

  function opDifference(d1, d2) {
    return Math.max(d1, -d2);
  }

  function opSmoothMin(d1, d2, k) {
    if (!k || k <= 1e-6) return Math.min(d1, d2);
    var h = clamp(0.5 + (0.5 * (d2 - d1)) / k, 0.0, 1.0);
    return d2 * (1.0 - h) + d1 * h - k * h * (1.0 - h);
  }

  function evalPrimitive(px, py, prim) {
    switch (prim.type) {
      case 'circle':
        return sdCircle(px, py, prim.x, prim.y, prim.r || 50);
      case 'box':
        return sdOrientedBox(px, py, prim.x, prim.y, prim.hw || 48, prim.hh || 34, prim.angle || 0);
      case 'capsule': {
        var halfLen = prim.halfLen || 42;
        var ang = prim.angle || 0;
        var dx = Math.cos(ang) * halfLen;
        var dy = Math.sin(ang) * halfLen;
        return sdCapsule(px, py, prim.x - dx, prim.y - dy, prim.x + dx, prim.y + dy, prim.r || 24);
      }
      case 'triangle':
        return sdEquilateralTriangle(px, py, prim.x, prim.y, prim.r || 56, prim.angle || 0);
      case 'hexagon':
        return sdHexagon(px, py, prim.x, prim.y, prim.r || 52, prim.angle || 0);
      default:
        return sdCircle(px, py, prim.x, prim.y, prim.r || 50);
    }
  }

  function evaluateSceneSDF(px, py, primitives, smoothK) {
    if (!primitives || primitives.length === 0) return 9999;
    var d = evalPrimitive(px, py, primitives[0]);
    for (var i = 1; i < primitives.length; i++) {
      var prim = primitives[i];
      var dp = evalPrimitive(px, py, prim);
      var op = prim.op || 'union';
      if (op === 'smooth') {
        d = opSmoothMin(d, dp, smoothK);
      } else if (op === 'diff') {
        d = opDifference(d, dp);
      } else if (op === 'intersect') {
        d = opIntersection(d, dp);
      } else {
        d = opUnion(d, dp);
      }
    }
    return d;
  }

  // =========================================================================
  // Sphere-Tracing, Surface Normal Gradient & Soft Penumbra Shadow
  // =========================================================================

  function estimateNormal(px, py, primitives, smoothK, eps) {
    var e = eps || 0.5;
    var gx =
      evaluateSceneSDF(px + e, py, primitives, smoothK) -
      evaluateSceneSDF(px - e, py, primitives, smoothK);
    var gy =
      evaluateSceneSDF(px, py + e, primitives, smoothK) -
      evaluateSceneSDF(px, py - e, primitives, smoothK);
    var len = Math.sqrt(gx * gx + gy * gy);
    if (len < 1e-8) return { x: 0, y: -1 };
    return { x: gx / len, y: gy / len };
  }

  function computeSoftShadow(ox, oy, lx, ly, primitives, smoothK, shadowK) {
    var dx = lx - ox;
    var dy = ly - oy;
    var maxT = Math.sqrt(dx * dx + dy * dy);
    if (maxT < 1e-4) return 1.0;
    dx /= maxT;
    dy /= maxT;

    var k = shadowK || 12;
    var res = 1.0;
    var t = 4.0;
    for (var i = 0; i < 36 && t < maxT; i++) {
      var d = evaluateSceneSDF(ox + dx * t, oy + dy * t, primitives, smoothK);
      if (d < 0.35) return 0.0;
      res = Math.min(res, (k * d) / t);
      t += clamp(d, 1.5, 45);
    }
    return clamp(res, 0.0, 1.0);
  }

  function sphereTrace(ox, oy, dirX, dirY, primitives, options) {
    var opts = options || {};
    var maxSteps = clamp(Math.round(opts.maxSteps || 32), 1, 96);
    var maxDist = opts.maxDist || 960;
    var hitEps = opts.hitEps || 0.65;
    var smoothK = opts.smoothK || 0;

    var len = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
    var dx = dirX / len;
    var dy = dirY / len;

    var steps = [];
    var t = 0;
    var hit = false;
    var hitPoint = null;
    var normal = null;
    var shadowFactor = 1.0;

    for (var i = 0; i < maxSteps; i++) {
      var px = ox + dx * t;
      var py = oy + dy * t;
      var r = evaluateSceneSDF(px, py, primitives, smoothK);
      steps.push({ x: px, y: py, r: r, t: t });

      if (r < hitEps) {
        hit = true;
        hitPoint = { x: px, y: py };
        normal = estimateNormal(px, py, primitives, smoothK, 0.5);
        if (opts.light) {
          shadowFactor = computeSoftShadow(
            px + normal.x * 2.0,
            py + normal.y * 2.0,
            opts.light.x,
            opts.light.y,
            primitives,
            smoothK,
            opts.shadowK || 10
          );
        }
        break;
      }

      t += r;
      if (t > maxDist) break;
    }

    return {
      hit: hit,
      steps: steps,
      stepCount: steps.length,
      hitPoint: hitPoint,
      hitDist: hit ? t : null,
      normal: normal,
      shadowFactor: shadowFactor,
      totalDist: t
    };
  }

  // =========================================================================
  // Interactive Canvas Workbench & Modal UI
  // =========================================================================

  var modalEl = null;
  var fieldCanvas = null;
  var fieldCtx = null;

  var state = {
    width: 780,
    height: 480,
    smoothK: 28,
    stepCap: 32,
    colormap: 'iq',
    primitives: [
      { id: 1, type: 'circle', label: 'Circle A', x: 380, y: 230, r: 68, op: 'union' },
      { id: 2, type: 'box', label: 'Oriented Box', x: 470, y: 245, hw: 56, hh: 40, angle: 0.35, op: 'smooth' },
      { id: 3, type: 'hexagon', label: 'Hex Cutout', x: 410, y: 205, r: 32, angle: 0.2, op: 'diff' }
    ],
    emitter: { x: 95, y: 255 },
    aim: { x: 250, y: 245 },
    light: { x: 240, y: 70 },
    dragTarget: null,
    nextId: 4
  };

  function renderDistanceFieldToBuffer() {
    var scale = 2;
    var bw = Math.floor(state.width / scale);
    var bh = Math.floor(state.height / scale);
    if (!fieldCanvas) {
      fieldCanvas = document.createElement('canvas');
      fieldCanvas.width = bw;
      fieldCanvas.height = bh;
      fieldCtx = fieldCanvas.getContext('2d');
    }

    var img = fieldCtx.createImageData(bw, bh);
    var data = img.data;
    var isCyber = state.colormap === 'cyber';

    for (var py = 0; py < bh; py++) {
      var wy = py * scale + 1;
      for (var px = 0; px < bw; px++) {
        var wx = px * scale + 1;
        var d = evaluateSceneSDF(wx, wy, state.primitives, state.smoothK);
        var idx = (py * bw + px) * 4;

        var rCol, gCol, bCol;
        if (d < 0) {
          rCol = isCyber ? 124 : 24;
          gCol = isCyber ? 58 : 112;
          bCol = isCyber ? 237 : 184;
        } else {
          rCol = isCyber ? 15 : 224;
          gCol = isCyber ? 23 : 122;
          bCol = isCyber ? 42 : 48;
        }

        // Exponential falloff + crisp concentric isoline bands
        var absD = Math.abs(d);
        var band = 0.84 + 0.16 * Math.cos(absD * 0.35);
        var fade = 1.0 - 0.55 * Math.exp(-absD * 0.045);
        var edge = Math.exp(-absD * 0.55);

        rCol = clamp(Math.round(rCol * band * fade + edge * 220), 0, 255);
        gCol = clamp(Math.round(gCol * band * fade + edge * 235), 0, 255);
        bCol = clamp(Math.round(bCol * band * fade + edge * 255), 0, 255);

        data[idx] = rCol;
        data[idx + 1] = gCol;
        data[idx + 2] = bCol;
        data[idx + 3] = 255;
      }
    }

    fieldCtx.putImageData(img, 0, 0);
  }

  function renderWorkbench(ctx) {
    renderDistanceFieldToBuffer();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(fieldCanvas, 0, 0, state.width, state.height);

    var dx = state.aim.x - state.emitter.x;
    var dy = state.aim.y - state.emitter.y;
    var trace = sphereTrace(state.emitter.x, state.emitter.y, dx, dy, state.primitives, {
      maxSteps: state.stepCap,
      smoothK: state.smoothK,
      light: state.light,
      shadowK: 10
    });

    // Ray line
    var rayLen = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / rayLen;
    var uy = dy / rayLen;
    var endX = trace.hit ? trace.hitPoint.x : state.emitter.x + ux * trace.totalDist;
    var endY = trace.hit ? trace.hitPoint.y : state.emitter.y + uy * trace.totalDist;

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(state.emitter.x, state.emitter.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Sphere-tracing march circles
    for (var i = 0; i < trace.steps.length; i++) {
      var st = trace.steps[i];
      if (st.r > 0.5) {
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
        ctx.stroke();
      }
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(st.x, st.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hit point, normal, and soft shadow ray
    if (trace.hit && trace.hitPoint) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(trace.hitPoint.x, trace.hitPoint.y);
      ctx.lineTo(state.light.x, state.light.y);
      ctx.stroke();
      ctx.setLineDash([]);

      if (trace.normal) {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(trace.hitPoint.x, trace.hitPoint.y);
        ctx.lineTo(
          trace.hitPoint.x + trace.normal.x * 36,
          trace.hitPoint.y + trace.normal.y * 36
        );
        ctx.stroke();
      }

      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(trace.hitPoint.x, trace.hitPoint.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Primitive center handles
    for (var p = 0; p < state.primitives.length; p++) {
      var prim = state.primitives[p];
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(prim.x, prim.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Light handle
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(state.light.x, state.light.y, 7, 0, Math.PI * 2);
    ctx.fill();

    // Emitter & Aim handles
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(state.emitter.x, state.emitter.y, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(state.aim.x, state.aim.y, 6, 0, Math.PI * 2);
    ctx.fill();

    updateTelemetryUI(trace);
  }

  function updateTelemetryUI(trace) {
    if (!modalEl) return;
    var elSteps = modalEl.querySelector('#sdf-stat-steps');
    var elDist = modalEl.querySelector('#sdf-stat-dist');
    var elNorm = modalEl.querySelector('#sdf-stat-normal');
    var elShadow = modalEl.querySelector('#sdf-stat-shadow');

    if (elSteps) elSteps.textContent = String(trace.stepCount);
    if (elDist) elDist.textContent = trace.hit ? trace.hitDist.toFixed(1) + ' px' : 'Miss';
    if (elNorm) {
      elNorm.textContent = trace.normal
        ? '(' + trace.normal.x.toFixed(2) + ', ' + trace.normal.y.toFixed(2) + ')'
        : '--';
    }
    if (elShadow) {
      elShadow.textContent = trace.hit ? Math.round(trace.shadowFactor * 100) + '%' : '--';
    }
  }

  function renderPrimitiveListUI() {
    if (!modalEl) return;
    var listEl = modalEl.querySelector('#sdf-prim-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    for (var i = 0; i < state.primitives.length; i++) {
      (function (idx) {
        var prim = state.primitives[idx];
        var row = document.createElement('div');
        row.className = 'sdf-prim-row';
        row.innerHTML =
          '<span class="sdf-prim-name">' + prim.label + '</span>' +
          (idx === 0
            ? '<span class="sdf-prim-base">Base</span>'
            : '<select class="sdf-prim-op">' +
                '<option value="union"' + (prim.op === 'union' ? ' selected' : '') + '>Union</option>' +
                '<option value="smooth"' + (prim.op === 'smooth' ? ' selected' : '') + '>Smooth-Min</option>' +
                '<option value="diff"' + (prim.op === 'diff' ? ' selected' : '') + '>Diff</option>' +
                '<option value="intersect"' + (prim.op === 'intersect' ? ' selected' : '') + '>Intersect</option>' +
              '</select>') +
          (state.primitives.length > 1
            ? '<button type="button" class="sdf-prim-del" aria-label="Remove primitive">x</button>'
            : '');

        var sel = row.querySelector('.sdf-prim-op');
        if (sel) {
          sel.addEventListener('change', function () {
            prim.op = this.value;
            redraw();
          });
        }
        var del = row.querySelector('.sdf-prim-del');
        if (del) {
          del.addEventListener('click', function () {
            state.primitives.splice(idx, 1);
            renderPrimitiveListUI();
            redraw();
          });
        }
        listEl.appendChild(row);
      })(i);
    }
  }

  function redraw() {
    if (!modalEl) return;
    var canvas = modalEl.querySelector('#sdf-canvas');
    if (canvas) renderWorkbench(canvas.getContext('2d'));
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'sdf-modal';
    overlay.className = 'sdf-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '2D SDF Raymarching Sphere-Trace Stepper and CSG Lab');

    overlay.innerHTML =
      '<div class="sdf-dialog">' +
        '<header class="sdf-header">' +
          '<div>' +
            '<h2>2D SDF Raymarching Sphere-Trace Stepper & CSG Lab</h2>' +
            '<p class="sdf-subtitle">Drag cyan Emitter, pink Aim handle, yellow Light, or shape centers directly on canvas</p>' +
          '</div>' +
          '<button type="button" class="sdf-close-btn" id="sdf-close-btn">Close</button>' +
        '</header>' +
        '<div class="sdf-body">' +
          '<aside class="sdf-controls">' +
            '<div class="sdf-group">' +
              '<label class="sdf-label">Add CSG Primitive</label>' +
              '<div class="sdf-btn-row">' +
                '<button type="button" class="sdf-btn" data-add="circle">+ Circle</button>' +
                '<button type="button" class="sdf-btn" data-add="box">+ Box</button>' +
                '<button type="button" class="sdf-btn" data-add="capsule">+ Capsule</button>' +
                '<button type="button" class="sdf-btn" data-add="triangle">+ Tri</button>' +
                '<button type="button" class="sdf-btn" data-add="hexagon">+ Hex</button>' +
              '</div>' +
            '</div>' +
            '<div class="sdf-group">' +
              '<label class="sdf-label">CSG Primitive Stack</label>' +
              '<div id="sdf-prim-list" class="sdf-prim-list"></div>' +
            '</div>' +
            '<div class="sdf-group">' +
              '<label class="sdf-label" for="sdf-smooth-slider">Smooth-Min k (<span id="sdf-smooth-val">28</span>)</label>' +
              '<input id="sdf-smooth-slider" type="range" min="0" max="80" step="1" value="28">' +
            '</div>' +
            '<div class="sdf-group">' +
              '<label class="sdf-label" for="sdf-step-slider">Step-Cap Scrubber (<span id="sdf-step-val">32</span>)</label>' +
              '<input id="sdf-step-slider" type="range" min="1" max="48" step="1" value="32">' +
            '</div>' +
            '<div class="sdf-group">' +
              '<label class="sdf-label" for="sdf-colormap-select">Isoline Colormap</label>' +
              '<select id="sdf-colormap-select" class="sdf-select">' +
                '<option value="iq">IQ Classic (Warm / Cyan)</option>' +
                '<option value="cyber">Neon Cyber (Dark / Violet)</option>' +
              '</select>' +
            '</div>' +
            '<div class="sdf-telemetry">' +
              '<div class="sdf-stat"><span>Steps</span><strong id="sdf-stat-steps">0</strong></div>' +
              '<div class="sdf-stat"><span>Hit Dist</span><strong id="sdf-stat-dist">--</strong></div>' +
              '<div class="sdf-stat"><span>Normal</span><strong id="sdf-stat-normal">--</strong></div>' +
              '<div class="sdf-stat"><span>Shadow</span><strong id="sdf-stat-shadow">--</strong></div>' +
            '</div>' +
          '</aside>' +
          '<div class="sdf-stage-wrap">' +
            '<canvas id="sdf-canvas" width="780" height="480"></canvas>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    renderPrimitiveListUI();
    return overlay;
  }

  function bindModalEvents(overlay) {
    var canvas = overlay.querySelector('#sdf-canvas');

    overlay.querySelector('#sdf-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    var addBtns = overlay.querySelectorAll('[data-add]');
    for (var i = 0; i < addBtns.length; i++) {
      addBtns[i].addEventListener('click', function () {
        if (state.primitives.length >= 7) return;
        var type = this.getAttribute('data-add');
        var id = state.nextId++;
        state.primitives.push({
          id: id,
          type: type,
          label: type.charAt(0).toUpperCase() + type.slice(1) + ' ' + id,
          x: 340 + ((id * 37) % 180),
          y: 160 + ((id * 53) % 160),
          r: 44,
          hw: 44,
          hh: 32,
          halfLen: 40,
          angle: 0.25 * (id % 4),
          op: 'smooth'
        });
        renderPrimitiveListUI();
        redraw();
      });
    }

    var smoothSlider = overlay.querySelector('#sdf-smooth-slider');
    var smoothVal = overlay.querySelector('#sdf-smooth-val');
    smoothSlider.addEventListener('input', function () {
      state.smoothK = parseFloat(this.value);
      smoothVal.textContent = String(state.smoothK);
      redraw();
    });

    var stepSlider = overlay.querySelector('#sdf-step-slider');
    var stepVal = overlay.querySelector('#sdf-step-val');
    stepSlider.addEventListener('input', function () {
      state.stepCap = parseInt(this.value, 10);
      stepVal.textContent = String(state.stepCap);
      redraw();
    });

    overlay.querySelector('#sdf-colormap-select').addEventListener('change', function () {
      state.colormap = this.value;
      redraw();
    });

    function getCoords(ev) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
        y: ((ev.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    function dist2(a, b) {
      var dx = a.x - b.x;
      var dy = a.y - b.y;
      return Math.sqrt(dx * dx + dy * dy);
    }

    canvas.addEventListener('pointerdown', function (ev) {
      var pt = getCoords(ev);
      if (dist2(pt, state.emitter) < 16) {
        state.dragTarget = state.emitter;
      } else if (dist2(pt, state.aim) < 16) {
        state.dragTarget = state.aim;
      } else if (dist2(pt, state.light) < 16) {
        state.dragTarget = state.light;
      } else {
        for (var p = state.primitives.length - 1; p >= 0; p--) {
          if (dist2(pt, state.primitives[p]) < 24) {
            state.dragTarget = state.primitives[p];
            break;
          }
        }
      }
      if (state.dragTarget) {
        canvas.setPointerCapture(ev.pointerId);
      }
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (!state.dragTarget) return;
      var pt = getCoords(ev);
      state.dragTarget.x = clamp(pt.x, 10, state.width - 10);
      state.dragTarget.y = clamp(pt.y, 10, state.height - 10);
      redraw();
    });

    canvas.addEventListener('pointerup', function () {
      state.dragTarget = null;
    });
  }

  function openModal() {
    var overlay = buildModalDOM();
    overlay.classList.add('is-open');
    redraw();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('sdf-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'sdf-trigger-btn';
    btn.type = 'button';
    btn.className = 'sdf-nav-btn';
    btn.setAttribute('aria-label', 'Open 2D SDF Raymarching Sphere-Trace Stepper');
    btn.setAttribute('title', '2D SDF Raymarch Stepper');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="4"></circle>' +
      '<line x1="2" y1="12" x2="12" y2="12"></line>' +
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
    sdCircle: sdCircle,
    sdOrientedBox: sdOrientedBox,
    sdCapsule: sdCapsule,
    sdEquilateralTriangle: sdEquilateralTriangle,
    sdHexagon: sdHexagon,
    opUnion: opUnion,
    opIntersection: opIntersection,
    opDifference: opDifference,
    opSmoothMin: opSmoothMin,
    evaluateSceneSDF: evaluateSceneSDF,
    estimateNormal: estimateNormal,
    computeSoftShadow: computeSoftShadow,
    sphereTrace: sphereTrace,
    openModal: openModal,
    closeModal: closeModal
  };
});

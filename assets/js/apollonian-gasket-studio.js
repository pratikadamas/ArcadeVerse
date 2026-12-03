/**
 * ArcadeVerse - Descartes Circle Theorem Apollonian Fractal Gasket Complex Solver Studio
 * Architectural Implementation for Issue #1814
 *
 * - Dedicated Complex(re, im) algebraic library (add, sub, mul, div, scale, abs, sqrt).
 * - Complex Descartes Circle Theorem solver computing exact tangent curvatures and centers:
 *   k4 = k1 + k2 + k3 +/- 2*sqrt(k1*k2 + k2*k3 + k3*k1)
 *   z4*k4 = z1*k1 + z2*k2 + z3*k3 +/- 2*sqrt(z1*k1*z2*k2 + ...)
 * - BFS Priority-Queue Fractal Gasket Generator with minimum radius threshold and spatial deduplication.
 * - Integral Apollonian Seeds: Symmetric (-1,2,2,3), Bugle (-6,11,14,15), External Tangent Trio (2,2,2).
 * - Interactive 2D Canvas with zoom/pan, Ford-number curvature labels, palette mapper, PNG & SVG export.
 * - 100% Pure Vanilla JS; zero external math/fractal libraries, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeApollonianStudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_CIRCLES_CAP = 2400;

  // =========================================================================
  // 1. Complex(re, im) Algebraic Library
  // =========================================================================

  function Complex(re, im) {
    this.re = Number(re) || 0;
    this.im = Number(im) || 0;
  }

  Complex.prototype.add = function (other) {
    return new Complex(this.re + other.re, this.im + other.im);
  };

  Complex.prototype.sub = function (other) {
    return new Complex(this.re - other.re, this.im - other.im);
  };

  Complex.prototype.mul = function (other) {
    return new Complex(
      this.re * other.re - this.im * other.im,
      this.re * other.im + this.im * other.re
    );
  };

  Complex.prototype.div = function (other) {
    var denom = other.re * other.re + other.im * other.im;
    if (denom === 0) return new Complex(0, 0);
    return new Complex(
      (this.re * other.re + this.im * other.im) / denom,
      (this.im * other.re - this.re * other.im) / denom
    );
  };

  Complex.prototype.scale = function (scalar) {
    return new Complex(this.re * scalar, this.im * scalar);
  };

  Complex.prototype.abs = function () {
    return Math.hypot(this.re, this.im);
  };

  Complex.prototype.neg = function () {
    return new Complex(-this.re, -this.im);
  };

  Complex.prototype.sqrt = function () {
    var r = this.abs();
    if (r === 0) return new Complex(0, 0);
    var halfAngle = Math.atan2(this.im, this.re) / 2;
    var mag = Math.sqrt(r);
    return new Complex(mag * Math.cos(halfAngle), mag * Math.sin(halfAngle));
  };

  // =========================================================================
  // 2. Complex Descartes Circle Theorem Solver
  // =========================================================================

  function Circle(k, center, depth) {
    this.k = k;
    this.center = center instanceof Complex ? center : new Complex(center.re, center.im);
    this.radius = Math.abs(k) > 1e-12 ? 1 / Math.abs(k) : Infinity;
    this.depth = depth || 0;
  }

  function areTangent(c1, c2, tol) {
    var eps = tol || 1e-4;
    var dist = c1.center.sub(c2.center).abs();
    // Internal tangency if opposite curvature signs (enclosing circle)
    var expected = (c1.k * c2.k < 0)
      ? Math.abs(c1.radius - c2.radius)
      : (c1.radius + c2.radius);
    return Math.abs(dist - expected) <= eps;
  }

  /**
   * Solves the two Soddy circles mutually tangent to (c1, c2, c3) via
   * Complex Descartes Circle Theorem.
   *
   * @param {Circle} c1
   * @param {Circle} c2
   * @param {Circle} c3
   * @param {number} [nextDepth=1]
   * @returns {Array<Circle>} Up to 2 valid tangent Soddy circles
   */
  function solveDescartesCircles(c1, c2, c3, nextDepth) {
    var k1 = c1.k;
    var k2 = c2.k;
    var k3 = c3.k;

    var sumK = k1 + k2 + k3;
    var prodK = k1 * k2 + k2 * k3 + k3 * k1;
    var discK = 2 * Math.sqrt(Math.max(0, prodK));

    var kSolutions = [sumK + discK, sumK - discK];

    var w1 = c1.center.scale(k1);
    var w2 = c2.center.scale(k2);
    var w3 = c3.center.scale(k3);

    var sumW = w1.add(w2).add(w3);
    var prodW = w1.mul(w2).add(w2.mul(w3)).add(w3.mul(w1));
    var sqrtW2 = prodW.sqrt().scale(2);

    var wCandidates = [sumW.add(sqrtW2), sumW.sub(sqrtW2)];
    var results = [];

    for (var i = 0; i < kSolutions.length; i++) {
      var k4 = kSolutions[i];
      if (Math.abs(k4) < 1e-9) continue;

      var bestCircle = null;
      var bestErr = Infinity;

      for (var j = 0; j < wCandidates.length; j++) {
        var z4 = wCandidates[j].scale(1 / k4);
        var cand = new Circle(k4, z4, nextDepth || 1);
        var err = 0;
        var pairs = [c1, c2, c3];
        for (var p = 0; p < pairs.length; p++) {
          var dist = cand.center.sub(pairs[p].center).abs();
          var expected = (cand.k * pairs[p].k < 0)
            ? Math.abs(cand.radius - pairs[p].radius)
            : (cand.radius + pairs[p].radius);
          err += Math.abs(dist - expected);
        }
        if (err < bestErr) {
          bestErr = err;
          bestCircle = cand;
        }
      }

      if (bestCircle && bestErr < 1e-2) {
        results.push(bestCircle);
      }
    }

    return results;
  }

  // =========================================================================
  // 3. Seed Presets & BFS Priority-Queue Fractal Gasket Generator
  // =========================================================================

  var SEED_PRESETS = {
    symmetric: {
      label: 'Symmetric (-1, 2, 2, 3)',
      curvatures: [-1, 2, 2]
    },
    bugle: {
      label: 'Bugle (-6, 11, 14, 15)',
      curvatures: [-6, 11, 14]
    },
    external: {
      label: 'External Tangent Trio (2, 2, 2)',
      curvatures: [2, 2, 2]
    }
  };

  /**
   * Constructs 3 mutually tangent seed circles in the complex plane from 3 curvatures.
   */
  function buildSeedCircles(presetId) {
    var preset = SEED_PRESETS[presetId] || SEED_PRESETS.symmetric;
    var k1 = preset.curvatures[0];
    var k2 = preset.curvatures[1];
    var k3 = preset.curvatures[2];

    var r1 = 1 / Math.abs(k1);
    var r2 = 1 / Math.abs(k2);
    var r3 = 1 / Math.abs(k3);

    var c1 = new Circle(k1, new Complex(0, 0), 0);
    var d12 = k1 < 0 ? (r1 - r2) : (r1 + r2);
    var c2 = new Circle(k2, new Complex(d12, 0), 0);

    var d13 = k1 < 0 ? (r1 - r3) : (r1 + r3);
    var d23 = r2 + r3;
    var cosTheta = (d12 * d12 + d13 * d13 - d23 * d23) / (2 * d12 * d13);
    cosTheta = Math.max(-1, Math.min(1, cosTheta));
    var sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
    var c3 = new Circle(k3, new Complex(d13 * cosTheta, d13 * sinTheta), 0);

    return [c1, c2, c3];
  }

  function circleHashKey(c) {
    return (
      Math.round(c.center.re * 1e4) + ',' +
      Math.round(c.center.im * 1e4) + ',' +
      Math.round(c.k * 1e3)
    );
  }

  /**
   * Generates an Apollonian Fractal Gasket via BFS priority-ordered expansion.
   *
   * @param {string|Array<Circle>} seedOrPreset
   * @param {Object} [options] - { maxDepth, minRadius, maxCircles }
   * @returns {Array<Circle>}
   */
  function generateApollonianGasket(seedOrPreset, options) {
    var opts = options || {};
    var maxDepth = typeof opts.maxDepth === 'number' ? opts.maxDepth : 6;
    var minRadius = typeof opts.minRadius === 'number' ? opts.minRadius : 0.008;
    var maxCircles = typeof opts.maxCircles === 'number' ? opts.maxCircles : MAX_CIRCLES_CAP;

    var seeds = Array.isArray(seedOrPreset) ? seedOrPreset : buildSeedCircles(seedOrPreset);
    var c1 = seeds[0];
    var c2 = seeds[1];
    var c3 = seeds[2];

    var allCircles = [c1, c2, c3];
    var seen = new Set();
    allCircles.forEach(function (c) { seen.add(circleHashKey(c)); });

    // Initial two Soddy circles from the 3-circle seed
    var queue = [];
    var initial = solveDescartesCircles(c1, c2, c3, 1);
    for (var i = 0; i < initial.length; i++) {
      var initC = initial[i];
      var key = circleHashKey(initC);
      if (!seen.has(key) && initC.radius >= minRadius) {
        seen.add(key);
        allCircles.push(initC);
        queue.push([c1, c2, initC, 1]);
        queue.push([c2, c3, initC, 1]);
        queue.push([c1, c3, initC, 1]);
      }
    }

    var head = 0;
    while (head < queue.length && allCircles.length < maxCircles) {
      var item = queue[head++];
      var a = item[0];
      var b = item[1];
      var c = item[2];
      var depth = item[3];

      if (depth >= maxDepth) continue;

      var children = solveDescartesCircles(a, b, c, depth + 1);
      for (var j = 0; j < children.length; j++) {
        var child = children[j];
        if (child.radius < minRadius) continue;
        var cKey = circleHashKey(child);
        if (!seen.has(cKey)) {
          seen.add(cKey);
          allCircles.push(child);
          if (allCircles.length >= maxCircles) break;
          queue.push([a, b, child, depth + 1]);
          queue.push([b, c, child, depth + 1]);
          queue.push([a, c, child, depth + 1]);
        }
      }
    }

    return allCircles;
  }

  // =========================================================================
  // 4. Palettes, 2D Canvas Studio Renderer & SVG/PNG Export
  // =========================================================================

  var PALETTES = {
    neon: ['#22d3ee', '#a855f7', '#ec4899', '#38bdf8', '#10b981'],
    gold: ['#fbbf24', '#f59e0b', '#d97706', '#fde68a', '#fef08a'],
    plasma: ['#f43f5e', '#c084fc', '#818cf8', '#fb7185', '#e879f9'],
    mono: ['#f8fafc', '#cbd5e1', '#94a3b8', '#64748b', '#e2e8f0']
  };

  var studioState = {
    preset: 'symmetric',
    maxDepth: 6,
    showLabels: true,
    palette: 'neon',
    zoom: 1,
    panX: 0,
    panY: 0,
    circles: []
  };

  function getStrokeColor(circle, paletteId) {
    var pal = PALETTES[paletteId] || PALETTES.neon;
    return pal[circle.depth % pal.length];
  }

  function exportGasketSvg(circles, paletteId) {
    var list = Array.isArray(circles) ? circles : studioState.circles;
    var size = 800;
    var scale = 340;
    var cx = size / 2;
    var cy = size / 2;

    var shapes = list.map(function (c) {
      var x = (cx + c.center.re * scale).toFixed(2);
      var y = (cy - c.center.im * scale).toFixed(2);
      var r = (c.radius * scale).toFixed(2);
      var color = getStrokeColor(c, paletteId || studioState.palette);
      return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="1.4"/>';
    }).join('');

    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '">' +
      '<rect width="' + size + '" height="' + size + '" fill="#020617"/>' +
      shapes +
      '</svg>';
  }

  function renderCanvas() {
    if (typeof document === 'undefined') return;
    var canvas = document.getElementById('ags-canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return;

    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, h);

    var baseScale = Math.min(w, h) * 0.42 * studioState.zoom;
    var cx = w / 2 + studioState.panX;
    var cy = h / 2 + studioState.panY;

    for (var i = 0; i < studioState.circles.length; i++) {
      var c = studioState.circles[i];
      var px = cx + c.center.re * baseScale;
      var py = cy - c.center.im * baseScale;
      var pr = c.radius * baseScale;

      if (pr < 0.8) continue;

      var color = getStrokeColor(c, studioState.palette);
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = c.k < 0 ? 2.2 : 1.3;
      ctx.stroke();

      if (studioState.showLabels && pr >= 14 && c.k > 0) {
        var roundedK = Math.abs(c.k - Math.round(c.k)) < 1e-3 ? String(Math.round(c.k)) : c.k.toFixed(1);
        ctx.fillStyle = color;
        ctx.font = 'bold ' + Math.max(9, Math.min(18, Math.floor(pr * 0.48))) + 'px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(roundedK, px, py);
      }
    }

    var statsEl = document.getElementById('ags-stats-box');
    if (statsEl) {
      statsEl.textContent =
        'Circles: ' + studioState.circles.length +
        ' | Depth: ' + studioState.maxDepth +
        ' | Zoom: ' + studioState.zoom.toFixed(2) + 'x';
    }
  }

  function recomputeAndDraw() {
    studioState.circles = generateApollonianGasket(studioState.preset, {
      maxDepth: studioState.maxDepth,
      minRadius: 0.006
    });
    renderCanvas();
  }

  function ensureModal() {
    if (typeof document === 'undefined') return null;
    var existing = document.getElementById('ags-studio-modal');
    if (existing) return existing;

    var html = '' +
      '<div class="ags-modal-overlay" id="ags-studio-modal" role="dialog" aria-modal="true" aria-labelledby="ags-modal-title" aria-hidden="true">' +
      '  <div class="ags-modal-card">' +
      '    <div class="ags-header">' +
      '      <div class="ags-title-wrap">' +
      '        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="4"></circle><circle cx="12" cy="5" r="2"></circle></svg>' +
      '        <h3 class="ags-title" id="ags-modal-title">Descartes Apollonian Fractal Gasket Studio</h3>' +
      '      </div>' +
      '      <button type="button" class="ags-close-btn" id="ags-close-btn" aria-label="Close Apollonian Studio">' +
      '        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
      '      </button>' +
      '    </div>' +
      '    <div class="ags-workspace">' +
      '      <div class="ags-controls-panel">' +
      '        <div class="ags-field">' +
      '          <label class="ags-label" for="ags-preset-select">Seed Curvature Preset</label>' +
      '          <select class="ags-select" id="ags-preset-select">' +
      '            <option value="symmetric" selected>Symmetric (-1, 2, 2, 3)</option>' +
      '            <option value="bugle">Bugle (-6, 11, 14, 15)</option>' +
      '            <option value="external">External Tangent Trio (2, 2, 2)</option>' +
      '          </select>' +
      '        </div>' +
      '        <div class="ags-field">' +
      '          <label class="ags-label" for="ags-depth-range"><span>Recursion Depth</span><span id="ags-depth-val">6</span></label>' +
      '          <input type="range" class="ags-range" id="ags-depth-range" min="2" max="9" value="6">' +
      '        </div>' +
      '        <div class="ags-field">' +
      '          <label class="ags-label" for="ags-palette-select">Color Palette</label>' +
      '          <select class="ags-select" id="ags-palette-select">' +
      '            <option value="neon" selected>Neon Cyber</option>' +
      '            <option value="gold">Solarized Gold</option>' +
      '            <option value="plasma">Plasma Violet</option>' +
      '            <option value="mono">Monochrome Ink</option>' +
      '          </select>' +
      '        </div>' +
      '        <label class="ags-checkbox-row" for="ags-labels-toggle">' +
      '          <span>Curvature Labels (k)</span>' +
      '          <input type="checkbox" id="ags-labels-toggle" checked>' +
      '        </label>' +
      '        <div class="ags-stats-box" id="ags-stats-box">Circles: 0</div>' +
      '        <div class="ags-btn-grid">' +
      '          <button type="button" class="ags-btn ags-btn-primary" id="ags-export-svg-btn">Export SVG</button>' +
      '          <button type="button" class="ags-btn" id="ags-export-png-btn">Export PNG</button>' +
      '          <button type="button" class="ags-btn" id="ags-reset-view-btn">Reset View</button>' +
      '        </div>' +
      '      </div>' +
      '      <div class="ags-canvas-stage">' +
      '        <canvas class="ags-canvas" id="ags-canvas" width="660" height="480"></canvas>' +
      '        <div class="ags-zoom-hud">' +
      '          <button type="button" class="ags-zoom-btn" id="ags-zoom-in" aria-label="Zoom In">+</button>' +
      '          <button type="button" class="ags-zoom-btn" id="ags-zoom-out" aria-label="Zoom Out">-</button>' +
      '        </div>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    document.body.appendChild(wrap.firstElementChild);

    var modal = document.getElementById('ags-studio-modal');
    document.getElementById('ags-close-btn').addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });

    document.getElementById('ags-preset-select').addEventListener('change', function (e) {
      studioState.preset = e.target.value;
      studioState.zoom = 1;
      studioState.panX = 0;
      studioState.panY = 0;
      recomputeAndDraw();
    });
    document.getElementById('ags-depth-range').addEventListener('input', function (e) {
      studioState.maxDepth = parseInt(e.target.value, 10) || 6;
      document.getElementById('ags-depth-val').textContent = String(studioState.maxDepth);
      recomputeAndDraw();
    });
    document.getElementById('ags-palette-select').addEventListener('change', function (e) {
      studioState.palette = e.target.value;
      renderCanvas();
    });
    document.getElementById('ags-labels-toggle').addEventListener('change', function (e) {
      studioState.showLabels = e.target.checked;
      renderCanvas();
    });

    document.getElementById('ags-zoom-in').addEventListener('click', function () {
      studioState.zoom = Math.min(12, studioState.zoom * 1.25);
      renderCanvas();
    });
    document.getElementById('ags-zoom-out').addEventListener('click', function () {
      studioState.zoom = Math.max(0.4, studioState.zoom / 1.25);
      renderCanvas();
    });
    document.getElementById('ags-reset-view-btn').addEventListener('click', function () {
      studioState.zoom = 1;
      studioState.panX = 0;
      studioState.panY = 0;
      renderCanvas();
    });

    document.getElementById('ags-export-svg-btn').addEventListener('click', function () {
      var svg = exportGasketSvg(studioState.circles, studioState.palette);
      var blob = new Blob([svg], { type: 'image/svg+xml' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'apollonian-gasket-' + studioState.preset + '.svg';
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('ags-export-png-btn').addEventListener('click', function () {
      var canvas = document.getElementById('ags-canvas');
      var a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'apollonian-gasket-' + studioState.preset + '.png';
      a.click();
    });

    // Interactive pan & wheel zoom
    var canvasEl = document.getElementById('ags-canvas');
    var dragging = false;
    var lastX = 0;
    var lastY = 0;
    canvasEl.addEventListener('pointerdown', function (e) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      studioState.panX += e.clientX - lastX;
      studioState.panY += e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      renderCanvas();
    });
    window.addEventListener('pointerup', function () {
      dragging = false;
    });
    canvasEl.addEventListener('wheel', function (e) {
      e.preventDefault();
      var factor = e.deltaY < 0 ? 1.12 : 0.89;
      studioState.zoom = Math.max(0.4, Math.min(12, studioState.zoom * factor));
      renderCanvas();
    }, { passive: false });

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
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    recomputeAndDraw();
  }

  function closeModal() {
    if (typeof document === 'undefined') return;
    var modal = document.getElementById('ags-studio-modal');
    if (modal) {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('apollonian-studio-trigger-btn')) return;

    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'apollonian-studio-trigger-btn';
    btn.type = 'button';
    btn.className = 'ags-nav-btn';
    btn.setAttribute('aria-label', 'Open Apollonian Fractal Gasket Studio');
    btn.setAttribute('title', 'Apollonian Fractal Gasket Studio');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="4"></circle><circle cx="12" cy="5" r="2"></circle>' +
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
    Complex: Complex,
    Circle: Circle,
    SEED_PRESETS: SEED_PRESETS,
    areTangent: areTangent,
    solveDescartesCircles: solveDescartesCircles,
    buildSeedCircles: buildSeedCircles,
    generateApollonianGasket: generateApollonianGasket,
    exportGasketSvg: exportGasketSvg,
    openModal: openModal,
    closeModal: closeModal
  };
});

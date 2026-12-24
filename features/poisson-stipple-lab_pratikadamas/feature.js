/**
 * ArcadeVerse - Bridson Poisson-Disc Blue-Noise Sampling & Weighted Stipple Art Generator
 * Architectural Implementation for Issue #1811
 *
 * - Robert Bridson's O(N) Poisson-Disc Sampler using spatial acceleration grid
 *   (cellSize = r / sqrt(2)) and annular ring candidate generation ([r, 2r]).
 * - Deterministic seeded PRNG (Mulberry32) + step-by-step Active Front Expansion trace.
 * - Variable-density importance sampling & weighted Lloyd/Voronoi relaxation for
 *   halftone stipple art against procedural grayscale patterns or uploaded images.
 * - Live Radial Power Spectrum (Blue-Noise Donut vs White Noise comparison).
 * - Vector SVG export.
 * - 100% Pure Vanilla JS; zero external sampling libraries, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePoissonStipple = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_WIDTH = 660;
  var DEFAULT_HEIGHT = 480;

  /**
   * Deterministic Mulberry32 PRNG for reproducible blue-noise sampling.
   */
  function createRng(seed) {
    var a = (Number(seed) || 1337) >>> 0;
    return function () {
      var t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Robert Bridson's O(N) Poisson-Disc Sampling algorithm.
   *
   * @param {number} width
   * @param {number} height
   * @param {number} r - Minimum Euclidean separation radius
   * @param {number} [k=30] - Rejection candidates per active sample
   * @param {Object} [options] - { seed, recordSteps }
   * @returns {{ points: Array<{x: number, y: number}>, cellSize: number, cols: number, rows: number, grid: Array, steps: Array }}
   */
  function bridsonPoissonSample(width, height, r, k, options) {
    var opts = options || {};
    var minRadius = Math.max(4, Number(r) || 16);
    var maxCandidates = Math.max(4, Math.min(60, Math.round(Number(k) || 30)));
    var rng = createRng(opts.seed !== undefined ? opts.seed : 42);
    var recordSteps = Boolean(opts.recordSteps);

    var cellSize = minRadius / Math.SQRT2;
    var cols = Math.ceil(width / cellSize);
    var rows = Math.ceil(height / cellSize);
    var grid = new Array(cols * rows).fill(-1);

    var points = [];
    var active = [];
    var steps = [];
    var rSq = minRadius * minRadius;

    function gridIndex(x, y) {
      var gx = Math.floor(x / cellSize);
      var gy = Math.floor(y / cellSize);
      if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) return -1;
      return gy * cols + gx;
    }

    function isValid(cx, cy) {
      if (cx < 0 || cx >= width || cy < 0 || cy >= height) return false;
      var gx = Math.floor(cx / cellSize);
      var gy = Math.floor(cy / cellSize);

      var x0 = Math.max(0, gx - 2);
      var x1 = Math.min(cols - 1, gx + 2);
      var y0 = Math.max(0, gy - 2);
      var y1 = Math.min(rows - 1, gy + 2);

      for (var yy = y0; yy <= y1; yy++) {
        for (var xx = x0; xx <= x1; xx++) {
          var pIdx = grid[yy * cols + xx];
          if (pIdx !== -1) {
            var p = points[pIdx];
            var dx = cx - p.x;
            var dy = cy - p.y;
            if (dx * dx + dy * dy < rSq) return false;
          }
        }
      }
      return true;
    }

    // Initial seed point
    var startPt = { x: rng() * width, y: rng() * height };
    points.push(startPt);
    active.push(0);
    grid[gridIndex(startPt.x, startPt.y)] = 0;
    if (recordSteps) {
      steps.push({ added: startPt, activeCount: 1 });
    }

    while (active.length > 0) {
      var randIdx = Math.floor(rng() * active.length);
      var baseIdx = active[randIdx];
      var base = points[baseIdx];
      var found = false;

      for (var attempt = 0; attempt < maxCandidates; attempt++) {
        var angle = rng() * Math.PI * 2;
        var mag = minRadius * (1 + rng()); // Annulus [r, 2r]
        var cx = base.x + Math.cos(angle) * mag;
        var cy = base.y + Math.sin(angle) * mag;

        if (isValid(cx, cy)) {
          var newIdx = points.length;
          var newPt = { x: cx, y: cy };
          points.push(newPt);
          active.push(newIdx);
          grid[gridIndex(cx, cy)] = newIdx;
          found = true;
          if (recordSteps) {
            steps.push({ added: newPt, parent: base, activeCount: active.length });
          }
          break;
        }
      }

      if (!found) {
        active.splice(randIdx, 1);
      }
    }

    return {
      points: points,
      cellSize: cellSize,
      cols: cols,
      rows: rows,
      grid: grid,
      steps: steps
    };
  }

  /**
   * Generates uniform white-noise points for side-by-side comparison.
   */
  function generateWhiteNoise(width, height, count, seed) {
    var rng = createRng(seed || 99);
    var pts = [];
    for (var i = 0; i < count; i++) {
      pts.push({ x: rng() * width, y: rng() * height });
    }
    return pts;
  }

  /**
   * Procedural grayscale importance density functions in [0, 1] (1 = darkest / highest density).
   */
  function evaluateProceduralDensity(x, y, width, height, mode) {
    var nx = (x / width) * 2 - 1;
    var ny = (y / height) * 2 - 1;
    var dist = Math.hypot(nx, ny);

    if (mode === 'cyber-ring') {
      var ring = Math.exp(-Math.pow((dist - 0.55) * 4.2, 2));
      var core = Math.exp(-Math.pow(dist * 3.5, 2));
      return Math.max(0.08, Math.min(1, ring * 0.9 + core * 0.85));
    }
    if (mode === 'wave-gradient') {
      var wave = 0.5 + 0.5 * Math.sin(nx * 5.0) * Math.cos(ny * 4.0);
      return Math.max(0.06, Math.min(1, wave));
    }
    // Default 'radial-portrait': shaded sphere with specular highlight
    var sphere = dist < 0.85 ? Math.max(0.1, 0.85 - (nx + 0.35) * 0.45 - (ny + 0.35) * 0.45) : 0.12;
    return Math.max(0.06, Math.min(1, sphere));
  }

  /**
   * Variable-density importance sampling + weighted Lloyd relaxation for halftone stipple art.
   */
  function generateWeightedStipples(width, height, targetCount, options) {
    var opts = options || {};
    var rng = createRng(opts.seed || 77);
    var densityFn = typeof opts.densityFn === 'function'
      ? opts.densityFn
      : function (x, y) { return evaluateProceduralDensity(x, y, width, height, opts.densityMode || 'radial-portrait'); };

    var count = Math.max(20, Math.min(1400, Math.round(Number(targetCount) || 450)));
    var pts = [];
    var guard = 0;
    while (pts.length < count && guard < count * 25) {
      guard++;
      var x = rng() * width;
      var y = rng() * height;
      var w = densityFn(x, y);
      if (rng() < w) {
        pts.push({ x: x, y: y, weight: w });
      }
    }

    // 2 iterations of fast grid-sampled weighted Lloyd relaxation
    var iterations = typeof opts.relaxIterations === 'number' ? opts.relaxIterations : 2;
    var sampleStep = 14;
    for (var it = 0; it < iterations && pts.length > 0; it++) {
      var sumX = new Float64Array(pts.length);
      var sumY = new Float64Array(pts.length);
      var sumW = new Float64Array(pts.length);

      for (var sy = sampleStep / 2; sy < height; sy += sampleStep) {
        for (var sx = sampleStep / 2; sx < width; sx += sampleStep) {
          var wSample = densityFn(sx, sy);
          if (wSample <= 0.02) continue;
          var bestIdx = 0;
          var bestD = Infinity;
          for (var p = 0; p < pts.length; p++) {
            var dx = sx - pts[p].x;
            var dy = sy - pts[p].y;
            var d2 = dx * dx + dy * dy;
            if (d2 < bestD) {
              bestD = d2;
              bestIdx = p;
            }
          }
          sumX[bestIdx] += sx * wSample;
          sumY[bestIdx] += sy * wSample;
          sumW[bestIdx] += wSample;
        }
      }

      for (var i = 0; i < pts.length; i++) {
        if (sumW[i] > 0) {
          pts[i].x = sumX[i] / sumW[i];
          pts[i].y = sumY[i] / sumW[i];
          pts[i].weight = densityFn(pts[i].x, pts[i].y);
        }
      }
    }

    return pts;
  }

  /**
   * Computes a radial spatial power spectrum across frequency bins [1..bins]
   * to visualize Blue Noise low-frequency suppression vs White Noise.
   */
  function computeRadialPowerSpectrum(points, width, height, bins) {
    var numBins = bins || 16;
    var spectrum = new Array(numBins).fill(0);
    if (!Array.isArray(points) || points.length === 0) return spectrum;

    var samplePts = points.slice(0, 180);
    var n = samplePts.length;

    for (var b = 0; b < numBins; b++) {
      var freq = (b + 1) * 1.6;
      var totalPower = 0;
      var angles = 6;
      for (var a = 0; a < angles; a++) {
        var theta = (a / angles) * Math.PI;
        var kx = (Math.cos(theta) * freq * Math.PI * 2) / width;
        var ky = (Math.sin(theta) * freq * Math.PI * 2) / height;
        var re = 0;
        var im = 0;
        for (var i = 0; i < n; i++) {
          var phase = kx * samplePts[i].x + ky * samplePts[i].y;
          re += Math.cos(phase);
          im -= Math.sin(phase);
        }
        totalPower += (re * re + im * im) / n;
      }
      spectrum[b] = totalPower / angles;
    }
    return spectrum;
  }

  function exportStippleSvg(points, width, height, dotRadius) {
    var w = width || DEFAULT_WIDTH;
    var h = height || DEFAULT_HEIGHT;
    var r = Number(dotRadius) || 2.5;
    var circles = (points || []).map(function (p) {
      var pr = p.weight !== undefined ? (1.1 + p.weight * r) : r;
      return '<circle cx="' + p.x.toFixed(2) + '" cy="' + p.y.toFixed(2) + '" r="' + pr.toFixed(2) + '" fill="#38bdf8"/>';
    }).join('');

    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '">' +
      '<rect width="' + w + '" height="' + h + '" fill="#020617"/>' +
      circles +
      '</svg>';
  }

  // =========================================================================
  // Interactive Workbench Modal UI
  // =========================================================================

  var labState = {
    mode: 'blue', // 'blue' | 'compare' | 'stipple'
    radius: 18,
    k: 30,
    stippleMode: 'radial-portrait',
    points: [],
    whitePoints: [],
    steps: [],
    playStep: -1,
    animTimer: null
  };

  function regenerate() {
    var w = DEFAULT_WIDTH;
    var h = DEFAULT_HEIGHT;
    if (labState.mode === 'stipple') {
      labState.points = generateWeightedStipples(w, h, 480, {
        seed: 77,
        densityMode: labState.stippleMode,
        relaxIterations: 2
      });
      labState.whitePoints = [];
      labState.steps = [];
      labState.playStep = -1;
    } else {
      var res = bridsonPoissonSample(w, h, labState.radius, labState.k, {
        seed: 42,
        recordSteps: true
      });
      labState.points = res.points;
      labState.steps = res.steps;
      labState.whitePoints = generateWhiteNoise(w, h, res.points.length, 99);
      labState.playStep = -1;
    }
    drawAll();
  }

  function drawAll() {
    if (typeof document === 'undefined') return;
    var canvas = document.getElementById('psl-canvas');
    var specCanvas = document.getElementById('psl-spectrum-canvas');
    var statsEl = document.getElementById('psl-stats-box');
    if (!canvas) return;

    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, h);

    if (labState.mode === 'compare') {
      var half = w / 2;
      // Left: White Noise
      ctx.fillStyle = '#f43f5e';
      for (var wi = 0; wi < labState.whitePoints.length; wi++) {
        var wp = labState.whitePoints[wi];
        if (wp.x < half) {
          ctx.beginPath();
          ctx.arc(wp.x, wp.y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Right: Blue Noise
      ctx.fillStyle = '#38bdf8';
      for (var bi = 0; bi < labState.points.length; bi++) {
        var bp = labState.points[bi];
        if (bp.x >= half) {
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(half, 0);
      ctx.lineTo(half, h);
      ctx.stroke();

      ctx.fillStyle = '#fda4af';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('WHITE NOISE (Clumps & Gaps)', 14, 22);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('BLUE NOISE (Bridson O(N))', half + 14, 22);
    } else if (labState.mode === 'stipple') {
      ctx.fillStyle = '#e2e8f0';
      for (var si = 0; si < labState.points.length; si++) {
        var sp = labState.points[si];
        var dotR = 1.2 + (sp.weight || 0.5) * 2.6;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      var limit = labState.playStep >= 0 ? Math.min(labState.points.length, labState.playStep + 1) : labState.points.length;
      for (var i = 0; i < limit; i++) {
        var p = labState.points[i];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      }
      if (labState.playStep >= 0 && labState.steps[labState.playStep]) {
        var cur = labState.steps[labState.playStep].added;
        ctx.beginPath();
        ctx.arc(cur.x, cur.y, labState.radius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    if (statsEl) {
      statsEl.textContent =
        'Samples (N): ' + labState.points.length +
        ' | Radius r: ' + labState.radius + 'px\n' +
        'Grid Cell: ' + (labState.radius / Math.SQRT2).toFixed(1) + 'px';
    }

    if (specCanvas) {
      var sctx = specCanvas.getContext('2d');
      sctx.fillStyle = '#020617';
      sctx.fillRect(0, 0, specCanvas.width, specCanvas.height);
      var blueSpec = computeRadialPowerSpectrum(labState.points, w, h, 16);
      var maxVal = Math.max.apply(null, blueSpec.concat([1]));
      var bw = specCanvas.width / blueSpec.length;
      for (var k = 0; k < blueSpec.length; k++) {
        var barH = (blueSpec[k] / maxVal) * (specCanvas.height - 12);
        sctx.fillStyle = '#38bdf8';
        sctx.fillRect(k * bw + 2, specCanvas.height - barH, bw - 4, barH);
      }
    }
  }

  function ensureModal() {
    if (typeof document === 'undefined') return null;
    var existing = document.getElementById('psl-lab-modal');
    if (existing) return existing;

    var html = '' +
      '<div class="psl-modal-overlay" id="psl-lab-modal" role="dialog" aria-modal="true" aria-labelledby="psl-modal-title" aria-hidden="true">' +
      '  <div class="psl-modal-card">' +
      '    <div class="psl-header">' +
      '      <div class="psl-title-wrap">' +
      '        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="6" r="2"></circle><circle cx="18" cy="7" r="2"></circle><circle cx="12" cy="13" r="2"></circle><circle cx="7" cy="18" r="2"></circle><circle cx="17" cy="17" r="2"></circle></svg>' +
      '        <h3 class="psl-title" id="psl-modal-title">Bridson Poisson-Disc Blue-Noise &amp; Stipple Art Lab</h3>' +
      '      </div>' +
      '      <button type="button" class="psl-close-btn" id="psl-close-btn" aria-label="Close Poisson Stipple Lab">' +
      '        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
      '      </button>' +
      '    </div>' +
      '    <div class="psl-workspace">' +
      '      <div class="psl-sidebar">' +
      '        <div class="psl-field">' +
      '          <label class="psl-label" for="psl-mode-select">Sampling Mode</label>' +
      '          <select class="psl-select" id="psl-mode-select">' +
      '            <option value="blue" selected>Blue Noise (Bridson O(N))</option>' +
      '            <option value="compare">Side-by-Side White vs Blue</option>' +
      '            <option value="stipple">Weighted Voronoi Stipple Art</option>' +
      '          </select>' +
      '        </div>' +
      '        <div class="psl-field">' +
      '          <label class="psl-label" for="psl-radius-range"><span>Minimum Radius (r)</span><span id="psl-radius-val">18</span></label>' +
      '          <input type="range" class="psl-range" id="psl-radius-range" min="8" max="40" value="18">' +
      '        </div>' +
      '        <div class="psl-field">' +
      '          <label class="psl-label" for="psl-k-range"><span>Rejection Limit (k)</span><span id="psl-k-val">30</span></label>' +
      '          <input type="range" class="psl-range" id="psl-k-range" min="5" max="50" value="30">' +
      '        </div>' +
      '        <div class="psl-btn-row">' +
      '          <button type="button" class="psl-btn" id="psl-play-front-btn">Animate Front</button>' +
      '          <button type="button" class="psl-btn psl-btn-primary" id="psl-export-svg-btn">Export SVG</button>' +
      '        </div>' +
      '        <div class="psl-stats-box" id="psl-stats-box">Samples: 0</div>' +
      '        <div class="psl-spectrum-wrap">' +
      '          <span class="psl-label">Radial Power Spectrum (Blue-Noise Void)</span>' +
      '          <canvas class="psl-spectrum-canvas" id="psl-spectrum-canvas" width="260" height="90"></canvas>' +
      '        </div>' +
      '      </div>' +
      '      <div class="psl-canvas-stage">' +
      '        <canvas class="psl-canvas" id="psl-canvas" width="660" height="480"></canvas>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    document.body.appendChild(wrap.firstElementChild);

    var modal = document.getElementById('psl-lab-modal');
    document.getElementById('psl-close-btn').addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });

    document.getElementById('psl-mode-select').addEventListener('change', function (e) {
      labState.mode = e.target.value;
      regenerate();
    });
    document.getElementById('psl-radius-range').addEventListener('input', function (e) {
      labState.radius = parseInt(e.target.value, 10) || 18;
      document.getElementById('psl-radius-val').textContent = String(labState.radius);
      regenerate();
    });
    document.getElementById('psl-k-range').addEventListener('input', function (e) {
      labState.k = parseInt(e.target.value, 10) || 30;
      document.getElementById('psl-k-val').textContent = String(labState.k);
      regenerate();
    });
    document.getElementById('psl-play-front-btn').addEventListener('click', function () {
      if (labState.animTimer) clearInterval(labState.animTimer);
      labState.mode = 'blue';
      document.getElementById('psl-mode-select').value = 'blue';
      regenerate();
      labState.playStep = 0;
      labState.animTimer = setInterval(function () {
        labState.playStep += 3;
        if (labState.playStep >= labState.points.length) {
          clearInterval(labState.animTimer);
          labState.animTimer = null;
          labState.playStep = -1;
        }
        drawAll();
      }, 24);
    });
    document.getElementById('psl-export-svg-btn').addEventListener('click', function () {
      var svg = exportStippleSvg(labState.points, DEFAULT_WIDTH, DEFAULT_HEIGHT, 2.5);
      var blob = new Blob([svg], { type: 'image/svg+xml' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'poisson-stipple-' + labState.mode + '.svg';
      a.click();
      URL.revokeObjectURL(url);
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
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    regenerate();
  }

  function closeModal() {
    if (labState.animTimer) {
      clearInterval(labState.animTimer);
      labState.animTimer = null;
    }
    if (typeof document === 'undefined') return;
    var modal = document.getElementById('psl-lab-modal');
    if (modal) {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('poisson-lab-trigger-btn')) return;

    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'poisson-lab-trigger-btn';
    btn.type = 'button';
    btn.className = 'psl-nav-btn';
    btn.setAttribute('aria-label', 'Open Poisson-Disc Blue-Noise & Stipple Lab');
    btn.setAttribute('title', 'Poisson-Disc Blue-Noise & Stipple Lab');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<circle cx="6" cy="6" r="2"></circle><circle cx="18" cy="7" r="2"></circle><circle cx="12" cy="13" r="2"></circle><circle cx="7" cy="18" r="2"></circle><circle cx="17" cy="17" r="2"></circle>' +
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
    createRng: createRng,
    bridsonPoissonSample: bridsonPoissonSample,
    generateWhiteNoise: generateWhiteNoise,
    evaluateProceduralDensity: evaluateProceduralDensity,
    generateWeightedStipples: generateWeightedStipples,
    computeRadialPowerSpectrum: computeRadialPowerSpectrum,
    exportStippleSvg: exportStippleSvg,
    openModal: openModal,
    closeModal: closeModal
  };
});

/**
 * ArcadeVerse - 2D Finite-Difference Time-Domain (FDTD) Electromagnetic Maxwell Waveguide Lab
 * Architectural Implementation for Issue #2330
 *
 * - 2D TM-mode Yee staggered grid (Ez, Hx, Hy) with graded absorbing boundary sponge,
 *   drawable PEC metal walls, dielectric lenses/blocks (epsR), and dipole antenna sources.
 * - Enforces Courant-Friedrichs-Lewy (CFL) 2D stability bound (Sc <= 1/sqrt(2)).
 * - 100% Pure Vanilla JS / HTML5 Canvas ImageData; zero external libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeFdtdMaxwellLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_COURANT_2D = Math.SQRT1_2; // 1 / sqrt(2)

  function isCourantStable(sc) {
    return Number.isFinite(sc) && sc > 0 && sc <= MAX_COURANT_2D + 1e-9;
  }

  function createFdtdGrid(width, height, courant) {
    var w = width || 160;
    var h = height || 110;
    var sc = Number.isFinite(courant) ? Math.min(courant, MAX_COURANT_2D * 0.96) : 0.5;
    var size = w * h;

    var epsR = new Float64Array(size);
    var sigma = new Float64Array(size);
    var pad = 10;

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = y * w + x;
        epsR[idx] = 1.0;

        var dx = Math.max(0, pad - x, x - (w - 1 - pad));
        var dy = Math.max(0, pad - y, y - (h - 1 - pad));
        var d = Math.max(dx, dy);
        if (d > 0) {
          var frac = d / pad;
          sigma[idx] = 0.28 * frac * frac;
        }
      }
    }

    return {
      width: w,
      height: h,
      courant: sc,
      stepCount: 0,
      Ez: new Float64Array(size),
      Hx: new Float64Array(size),
      Hy: new Float64Array(size),
      epsR: epsR,
      sigma: sigma,
      pec: new Uint8Array(size)
    };
  }

  function clearFields(grid) {
    grid.Ez.fill(0);
    grid.Hx.fill(0);
    grid.Hy.fill(0);
    grid.stepCount = 0;
  }

  function computeTotalFieldEnergy(grid) {
    var sum = 0;
    var n = grid.width * grid.height;
    for (var i = 0; i < n; i++) {
      sum +=
        0.5 *
        (grid.epsR[i] * grid.Ez[i] * grid.Ez[i] +
          grid.Hx[i] * grid.Hx[i] +
          grid.Hy[i] * grid.Hy[i]);
    }
    return sum;
  }

  /**
   * Advances 2D TM-mode Yee staggered grid by 1 time step.
   */
  function stepFdtd(grid, sources) {
    var w = grid.width;
    var h = grid.height;
    var sc = grid.courant;
    var Ez = grid.Ez;
    var Hx = grid.Hx;
    var Hy = grid.Hy;
    var epsR = grid.epsR;
    var sigma = grid.sigma;
    var pec = grid.pec;

    // 1. Update magnetic fields Hx, Hy
    for (var y = 0; y < h - 1; y++) {
      var row = y * w;
      for (var x = 0; x < w - 1; x++) {
        var idx = row + x;
        var damp = 1.0 / (1.0 + sigma[idx]);
        Hx[idx] = damp * (Hx[idx] * (1.0 - sigma[idx]) - sc * (Ez[idx + w] - Ez[idx]));
        Hy[idx] = damp * (Hy[idx] * (1.0 - sigma[idx]) + sc * (Ez[idx + 1] - Ez[idx]));
      }
    }

    // 2. Update electric field Ez
    for (var y2 = 1; y2 < h - 1; y2++) {
      var row2 = y2 * w;
      for (var x2 = 1; x2 < w - 1; x2++) {
        var idx2 = row2 + x2;
        if (pec[idx2]) {
          Ez[idx2] = 0;
          continue;
        }
        var loss = sigma[idx2];
        var ca = (1.0 - loss) / (1.0 + loss);
        var cb = (sc / epsR[idx2]) / (1.0 + loss);
        var curlH = (Hy[idx2] - Hy[idx2 - 1]) - (Hx[idx2] - Hx[idx2 - w]);
        Ez[idx2] = ca * Ez[idx2] + cb * curlH;
      }
    }

    // 3. Inject sources
    if (sources && sources.length) {
      for (var s = 0; s < sources.length; s++) {
        var src = sources[s];
        if (src.x >= 1 && src.x < w - 1 && src.y >= 1 && src.y < h - 1) {
          var sIdx = src.y * w + src.x;
          if (!pec[sIdx]) {
            var freq = src.freq || 0.22;
            Ez[sIdx] += Math.sin(grid.stepCount * freq) * (src.amp || 1.2);
          }
        }
      }
    }

    grid.stepCount++;
  }

  function applyPresetGeometry(grid, presetName) {
    grid.pec.fill(0);
    grid.epsR.fill(1.0);
    clearFields(grid);

    var w = grid.width;
    var h = grid.height;

    if (presetName === 'lens') {
      // Convex dielectric lens (epsR = 3.2)
      var cx = Math.floor(w * 0.52);
      var cy = Math.floor(h * 0.5);
      for (var y = 14; y < h - 14; y++) {
        for (var x = cx - 14; x <= cx + 14; x++) {
          var dy = (y - cy) / (h * 0.36);
          var halfThick = Math.max(0, 12 * (1 - dy * dy));
          if (Math.abs(x - cx) <= halfThick) {
            grid.epsR[y * w + x] = 3.2;
          }
        }
      }
      return [{ x: Math.floor(w * 0.22), y: cy, freq: 0.25, amp: 1.4 }];
    }

    if (presetName === 'waveguide') {
      var topY = Math.floor(h * 0.36);
      var botY = Math.floor(h * 0.64);
      for (var xw = 18; xw < w - 24; xw++) {
        grid.pec[topY * w + xw] = 1;
        grid.pec[botY * w + xw] = 1;
      }
      return [{ x: 26, y: Math.floor(h * 0.5), freq: 0.24, amp: 1.3 }];
    }

    // Default: double-slit PEC wall
    var wallX = Math.floor(w * 0.45);
    var midY = Math.floor(h * 0.5);
    for (var ys = 12; ys < h - 12; ys++) {
      var inSlit1 = Math.abs(ys - (midY - 12)) <= 3;
      var inSlit2 = Math.abs(ys - (midY + 12)) <= 3;
      if (!inSlit1 && !inSlit2) {
        grid.pec[ys * w + wallX] = 1;
        grid.pec[ys * w + wallX + 1] = 1;
      }
    }
    return [{ x: Math.floor(w * 0.22), y: midY, freq: 0.26, amp: 1.4 }];
  }

  // =========================================================================
  // Interactive Canvas UI
  // =========================================================================

  var modalEl = null;
  var animFrameId = null;
  var state = {
    grid: null,
    sources: [],
    brush: 'pec',
    painting: false
  };

  function renderGridToCanvas(canvas) {
    if (!canvas || !state.grid) return;
    var g = state.grid;
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(g.width, g.height);
    var data = img.data;
    var n = g.width * g.height;

    for (var i = 0; i < n; i++) {
      var p = i * 4;
      if (g.pec[i]) {
        data[p] = 148;
        data[p + 1] = 163;
        data[p + 2] = 184;
        data[p + 3] = 255;
        continue;
      }
      var ez = g.Ez[i];
      var pos = Math.max(0, Math.min(1, ez * 1.4));
      var neg = Math.max(0, Math.min(1, -ez * 1.4));
      var diel = g.epsR[i] > 1.05 ? 36 : 0;

      data[p] = Math.round(pos * 255);
      data[p + 1] = Math.round(pos * 170 + neg * 195 + diel);
      data[p + 2] = Math.round(neg * 255 + diel * 1.4);
      data[p + 3] = 255;
    }

    ctx.putImageData(img, 0, 0);
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;
    var overlay = document.createElement('div');
    overlay.id = 'fdtd-modal';
    overlay.className = 'fdtd-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '2D FDTD Electromagnetic Maxwell Waveguide Lab');

    overlay.innerHTML =
      '<div class="fdtd-dialog">' +
        '<header class="fdtd-header">' +
          '<div>' +
            '<h2>2D FDTD Maxwell Electromagnetic Waveguide Lab</h2>' +
            '<p class="fdtd-subtitle">TM-mode Yee staggered grid (Ez, Hx, Hy) with absorbing boundaries</p>' +
          '</div>' +
          '<button type="button" class="fdtd-close-btn" id="fdtd-close-btn">Close</button>' +
        '</header>' +
        '<div class="fdtd-body">' +
          '<aside class="fdtd-controls">' +
            '<div class="fdtd-group"><label class="fdtd-label">Scene Preset</label><select id="fdtd-preset" class="fdtd-select"><option value="double-slit">Double-Slit Diffraction</option><option value="lens">Dielectric Focusing Lens</option><option value="waveguide">Metal Waveguide</option></select></div>' +
            '<div class="fdtd-group"><label class="fdtd-label">Draw Tool</label><select id="fdtd-brush" class="fdtd-select"><option value="pec">PEC Metal Wall</option><option value="dielectric">Dielectric (epsR=3.2)</option><option value="source">Move Dipole Source</option><option value="erase">Erase Cell</option></select></div>' +
            '<button type="button" class="fdtd-btn" id="fdtd-clear-btn">Clear Waves</button>' +
            '<div class="fdtd-stat"><span>Step</span><strong id="fdtd-step-val">0</strong></div>' +
            '<div class="fdtd-stat"><span>Courant Sc</span><strong>0.500</strong></div>' +
          '</aside>' +
          '<div class="fdtd-stage-wrap"><canvas id="fdtd-canvas" width="160" height="110"></canvas></div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;

    var canvas = overlay.querySelector('#fdtd-canvas');
    overlay.querySelector('#fdtd-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });
    overlay.querySelector('#fdtd-preset').addEventListener('change', function () {
      state.sources = applyPresetGeometry(state.grid, this.value);
    });
    overlay.querySelector('#fdtd-brush').addEventListener('change', function () {
      state.brush = this.value;
    });
    overlay.querySelector('#fdtd-clear-btn').addEventListener('click', function () {
      clearFields(state.grid);
    });

    function paintAt(ev) {
      if (!state.grid) return;
      var rect = canvas.getBoundingClientRect();
      var gx = Math.floor(((ev.clientX - rect.left) / rect.width) * state.grid.width);
      var gy = Math.floor(((ev.clientY - rect.top) / rect.height) * state.grid.height);
      if (gx < 2 || gx >= state.grid.width - 2 || gy < 2 || gy >= state.grid.height - 2) return;

      if (state.brush === 'source') {
        state.sources = [{ x: gx, y: gy, freq: 0.25, amp: 1.4 }];
        return;
      }
      for (var dy = -2; dy <= 2; dy++) {
        for (var dx = -2; dx <= 2; dx++) {
          var idx = (gy + dy) * state.grid.width + (gx + dx);
          if (state.brush === 'pec') {
            state.grid.pec[idx] = 1;
            state.grid.Ez[idx] = 0;
          } else if (state.brush === 'dielectric') {
            state.grid.pec[idx] = 0;
            state.grid.epsR[idx] = 3.2;
          } else {
            state.grid.pec[idx] = 0;
            state.grid.epsR[idx] = 1.0;
          }
        }
      }
    }

    canvas.addEventListener('pointerdown', function (ev) {
      state.painting = true;
      paintAt(ev);
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (state.painting) paintAt(ev);
    });
    canvas.addEventListener('pointerup', function () {
      state.painting = false;
    });

    return overlay;
  }

  function openModal() {
    var overlay = buildModalDOM();
    if (!state.grid) {
      state.grid = createFdtdGrid(160, 110, 0.5);
      state.sources = applyPresetGeometry(state.grid, 'double-slit');
    }
    overlay.classList.add('is-open');
    var canvas = overlay.querySelector('#fdtd-canvas');
    var stepEl = overlay.querySelector('#fdtd-step-val');

    function loop() {
      if (!modalEl || !modalEl.classList.contains('is-open')) return;
      stepFdtd(state.grid, state.sources);
      stepFdtd(state.grid, state.sources);
      renderGridToCanvas(canvas);
      if (stepEl) stepEl.textContent = String(state.grid.stepCount);
      animFrameId = window.requestAnimationFrame(loop);
    }
    if (animFrameId) window.cancelAnimationFrame(animFrameId);
    animFrameId = window.requestAnimationFrame(loop);
  }

  function closeModal() {
    if (animFrameId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    MAX_COURANT_2D: MAX_COURANT_2D,
    isCourantStable: isCourantStable,
    createFdtdGrid: createFdtdGrid,
    clearFields: clearFields,
    computeTotalFieldEnergy: computeTotalFieldEnergy,
    stepFdtd: stepFdtd,
    applyPresetGeometry: applyPresetGeometry,
    openModal: openModal,
    closeModal: closeModal
  };
});

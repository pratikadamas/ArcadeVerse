/**
 * ArcadeVerse - Coupled Kuramoto Phase-Oscillator Synchronization & Chimera-State Network
 * Architectural Implementation for Issue #2331
 *
 * - RK4-integrated Kuramoto phase-oscillator network supporting All-to-All mean-field
 *   synchronization and Nonlocal Ring Chimera-State coupling with phase lag alpha.
 * - Computes complex order parameter r * e^(i*psi) and renders Unit-Circle Phasor Plot
 *   plus scrolling r(t) synchronization timeline on 2D Canvas.
 * - 100% Pure Vanilla JS / 2D Canvas; zero external libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKuramotoSyncLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TWO_PI = Math.PI * 2;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function createRng(seed) {
    var s = (seed >>> 0) || 2331;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function wrapTwoPi(angle) {
    var a = angle % TWO_PI;
    return a < 0 ? a + TWO_PI : a;
  }

  function createKuramotoNetwork(options) {
    var opts = options || {};
    var count = clamp(Math.round(opts.count || 48), 8, 120);
    var omegaSpread = Number.isFinite(opts.omegaSpread) ? opts.omegaSpread : 1.0;
    var rng = createRng(opts.seed || 2331);

    var phases = new Float64Array(count);
    var omegas = new Float64Array(count);
    for (var i = 0; i < count; i++) {
      phases[i] = rng() * TWO_PI;
      // Centered symmetric frequency distribution
      omegas[i] = ((i + 0.5) / count - 0.5) * 2 * omegaSpread;
    }

    return {
      count: count,
      phases: phases,
      omegas: omegas,
      topology: opts.topology === 'ring' ? 'ring' : 'all',
      phaseLag: Number.isFinite(opts.phaseLag) ? opts.phaseLag : 0,
      ringRadius: Math.max(2, Math.floor(count * 0.25))
    };
  }

  /**
   * Computes complex order parameter r * e^(i * psi) = (1/N) * sum(e^(i * theta_j)).
   */
  function computeOrderParameter(phases) {
    var n = phases.length;
    if (n === 0) return { r: 0, psi: 0, x: 0, y: 0 };
    var sx = 0;
    var sy = 0;
    for (var i = 0; i < n; i++) {
      sx += Math.cos(phases[i]);
      sy += Math.sin(phases[i]);
    }
    var x = sx / n;
    var y = sy / n;
    var r = clamp(Math.sqrt(x * x + y * y), 0, 1);
    var psi = Math.atan2(y, x);
    return { r: r, psi: psi, x: x, y: y };
  }

  /**
   * 4th-order Runge-Kutta step for the Kuramoto phase-oscillator network.
   */
  function stepKuramotoRK4(network, dt, couplingK) {
    var n = network.count;
    var K = Number.isFinite(couplingK) ? couplingK : 1.5;
    var alpha = network.phaseLag || 0;
    var isRing = network.topology === 'ring';
    var rad = network.ringRadius || 4;
    var phases = network.phases;
    var omegas = network.omegas;

    function derivatives(th, out) {
      if (!isRing) {
        var op = computeOrderParameter(th);
        for (var i = 0; i < n; i++) {
          out[i] = omegas[i] + K * op.r * Math.sin(op.psi - th[i] - alpha);
        }
      } else {
        var norm = 2 * rad;
        for (var rIdx = 0; rIdx < n; rIdx++) {
          var sum = 0;
          for (var d = -rad; d <= rad; d++) {
            if (d === 0) continue;
            var j = (rIdx + d + n) % n;
            sum += Math.sin(th[j] - th[rIdx] - alpha);
          }
          out[rIdx] = omegas[rIdx] + (K / norm) * sum;
        }
      }
    }

    var k1 = new Float64Array(n);
    var k2 = new Float64Array(n);
    var k3 = new Float64Array(n);
    var k4 = new Float64Array(n);
    var tmp = new Float64Array(n);

    derivatives(phases, k1);
    for (var i2 = 0; i2 < n; i2++) tmp[i2] = phases[i2] + 0.5 * dt * k1[i2];
    derivatives(tmp, k2);
    for (var i3 = 0; i3 < n; i3++) tmp[i3] = phases[i3] + 0.5 * dt * k2[i3];
    derivatives(tmp, k3);
    for (var i4 = 0; i4 < n; i4++) tmp[i4] = phases[i4] + dt * k3[i4];
    derivatives(tmp, k4);

    for (var f = 0; f < n; f++) {
      phases[f] = wrapTwoPi(phases[f] + (dt / 6) * (k1[f] + 2 * k2[f] + 2 * k3[f] + k4[f]));
    }

    return computeOrderParameter(phases);
  }

  // =========================================================================
  // Interactive Canvas UI
  // =========================================================================

  var modalEl = null;
  var animFrameId = null;
  var state = {
    network: null,
    couplingK: 2.2,
    omegaSpread: 1.0,
    count: 48,
    topology: 'all',
    phaseLag: 0.0,
    rHistory: []
  };

  function resetNetwork() {
    state.network = createKuramotoNetwork({
      count: state.count,
      omegaSpread: state.omegaSpread,
      topology: state.topology,
      phaseLag: state.phaseLag,
      seed: Math.floor(Math.random() * 100000) + 1
    });
    state.rHistory = [];
  }

  function renderFrame() {
    if (!modalEl || !state.network) return;
    var op = stepKuramotoRK4(state.network, 0.03, state.couplingK);
    state.rHistory.push(op.r);
    if (state.rHistory.length > 220) state.rHistory.shift();

    var rEl = modalEl.querySelector('#ksl-r-val');
    if (rEl) rEl.textContent = op.r.toFixed(3);

    var phasorCanvas = modalEl.querySelector('#ksl-phasor-canvas');
    var timeCanvas = modalEl.querySelector('#ksl-time-canvas');

    if (phasorCanvas) {
      var ctx = phasorCanvas.getContext('2d');
      var w = phasorCanvas.width;
      var h = phasorCanvas.height;
      var cx = w * 0.5;
      var cy = h * 0.5;
      var rad = Math.min(w, h) * 0.4;

      ctx.clearRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, TWO_PI);
      ctx.stroke();

      // Centroid vector r * e^(i * psi)
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + op.x * rad, cy - op.y * rad);
      ctx.stroke();

      // Oscillator dots
      for (var i = 0; i < state.network.count; i++) {
        var th = state.network.phases[i];
        var ox = cx + Math.cos(th) * rad;
        var oy = cy - Math.sin(th) * rad;
        var hue = Math.round((th / TWO_PI) * 360);
        ctx.fillStyle = 'hsl(' + hue + ', 85%, 62%)';
        ctx.beginPath();
        ctx.arc(ox, oy, 4.5, 0, TWO_PI);
        ctx.fill();
      }
    }

    if (timeCanvas) {
      var tCtx = timeCanvas.getContext('2d');
      var tw = timeCanvas.width;
      var th2 = timeCanvas.height;
      tCtx.clearRect(0, 0, tw, th2);

      tCtx.strokeStyle = '#38bdf8';
      tCtx.lineWidth = 2;
      tCtx.beginPath();
      for (var k = 0; k < state.rHistory.length; k++) {
        var px = (k / Math.max(1, state.rHistory.length - 1)) * tw;
        var py = th2 - 10 - state.rHistory[k] * (th2 - 20);
        if (k === 0) tCtx.moveTo(px, py);
        else tCtx.lineTo(px, py);
      }
      tCtx.stroke();
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;
    var overlay = document.createElement('div');
    overlay.id = 'ksl-modal';
    overlay.className = 'ksl-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Kuramoto Phase-Oscillator Synchronization Lab');

    overlay.innerHTML =
      '<div class="ksl-dialog">' +
        '<header class="ksl-header">' +
          '<div>' +
            '<h2>Kuramoto Coupled Oscillator & Chimera-State Lab</h2>' +
            '<p class="ksl-subtitle">RK4 phase-locking dynamics, critical coupling K_c & order parameter r(t)</p>' +
          '</div>' +
          '<button type="button" class="ksl-close-btn" id="ksl-close-btn">Close</button>' +
        '</header>' +
        '<div class="ksl-body">' +
          '<aside class="ksl-controls">' +
            '<div class="ksl-group"><label class="ksl-label">Coupling K (<span id="ksl-k-val">2.20</span>)</label><input id="ksl-k" type="range" min="0" max="6" step="0.1" value="2.2"></div>' +
            '<div class="ksl-group"><label class="ksl-label">Oscillators N (<span id="ksl-n-val">48</span>)</label><input id="ksl-n" type="range" min="12" max="100" step="4" value="48"></div>' +
            '<div class="ksl-group"><label class="ksl-label">Topology</label><select id="ksl-topo" class="ksl-select"><option value="all">All-to-All Mean Field</option><option value="ring">Nonlocal Chimera Ring</option></select></div>' +
            '<div class="ksl-group"><label class="ksl-label">Phase Lag alpha (<span id="ksl-lag-val">0.00</span>)</label><input id="ksl-lag" type="range" min="0" max="1.5" step="0.05" value="0"></div>' +
            '<button type="button" class="ksl-btn" id="ksl-scatter-btn">Scatter Phases</button>' +
            '<div class="ksl-stat"><span>Order r(t)</span><strong id="ksl-r-val">0.000</strong></div>' +
          '</aside>' +
          '<div class="ksl-scopes">' +
            '<canvas id="ksl-phasor-canvas" width="320" height="320"></canvas>' +
            '<canvas id="ksl-time-canvas" width="380" height="160"></canvas>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;

    overlay.querySelector('#ksl-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });
    overlay.querySelector('#ksl-k').addEventListener('input', function () {
      state.couplingK = parseFloat(this.value);
      overlay.querySelector('#ksl-k-val').textContent = state.couplingK.toFixed(2);
    });
    overlay.querySelector('#ksl-n').addEventListener('input', function () {
      state.count = parseInt(this.value, 10);
      overlay.querySelector('#ksl-n-val').textContent = String(state.count);
      resetNetwork();
    });
    overlay.querySelector('#ksl-topo').addEventListener('change', function () {
      state.topology = this.value;
      if (state.network) state.network.topology = state.topology;
    });
    overlay.querySelector('#ksl-lag').addEventListener('input', function () {
      state.phaseLag = parseFloat(this.value);
      overlay.querySelector('#ksl-lag-val').textContent = state.phaseLag.toFixed(2);
      if (state.network) state.network.phaseLag = state.phaseLag;
    });
    overlay.querySelector('#ksl-scatter-btn').addEventListener('click', resetNetwork);

    return overlay;
  }

  function openModal() {
    var overlay = buildModalDOM();
    if (!state.network) resetNetwork();
    overlay.classList.add('is-open');
    function loop() {
      if (!modalEl || !modalEl.classList.contains('is-open')) return;
      renderFrame();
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
    createKuramotoNetwork: createKuramotoNetwork,
    computeOrderParameter: computeOrderParameter,
    stepKuramotoRK4: stepKuramotoRK4,
    openModal: openModal,
    closeModal: closeModal
  };
});

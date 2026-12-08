(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLicVectorField = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function createWhiteNoise(width, height, seed) {
    var s = (seed || 1337) >>> 0;
    var out = new Uint8Array(width * height);
    for (var i = 0; i < out.length; i++) {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      var r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      out[i] = Math.floor(r * 256);
    }
    return out;
  }

  /**
   * Compute normalized Hann filter kernel weights of length 2*halfLen + 1.
   */
  function computeHannKernel(halfLen, phase) {
    var L = Math.max(1, halfLen | 0);
    var len = 2 * L + 1;
    var weights = new Float64Array(len);
    var p = typeof phase === "number" ? phase : 0;
    var sum = 0;
    for (var i = 0; i < len; i++) {
      var u = i / (len - 1);
      var hann = 0.5 * (1.0 - Math.cos(2.0 * Math.PI * u));
      var mod = 0.65 + 0.35 * Math.cos(2.0 * Math.PI * (u - p));
      var w = hann * mod;
      weights[i] = w;
      sum += w;
    }
    if (sum > 0) {
      for (var j = 0; j < len; j++) {
        weights[j] /= sum;
      }
    }
    return weights;
  }

  /**
   * Evaluate 2D analytical vector field from dipole/vortex/source/sink poles.
   */
  function evaluateVectorField(x, y, poles) {
    var vx = 0;
    var vy = 0;
    for (var i = 0; i < poles.length; i++) {
      var p = poles[i];
      var dx = x - p.x;
      var dy = y - p.y;
      var r2 = dx * dx + dy * dy + 16.0;
      var str = p.strength || 1.0;
      if (p.type === "vortex") {
        vx += (-dy * str) / r2;
        vy += (dx * str) / r2;
      } else if (p.type === "sink") {
        vx -= (dx * str) / r2;
        vy -= (dy * str) / r2;
      } else {
        vx += (dx * str) / r2;
        vy += (dy * str) / r2;
      }
    }
    var mag = Math.sqrt(vx * vx + vy * vy);
    if (mag < 1e-8) {
      return { vx: 1.0, vy: 0.0, mag: 0 };
    }
    return { vx: vx / mag, vy: vy / mag, mag: mag };
  }

  /**
   * 2nd-order Runge-Kutta streamline step.
   */
  function rk2Step(x, y, dt, poles) {
    var v1 = evaluateVectorField(x, y, poles);
    var mx = x + 0.5 * dt * v1.vx;
    var my = y + 0.5 * dt * v1.vy;
    var v2 = evaluateVectorField(mx, my, poles);
    return {
      x: x + dt * v2.vx,
      y: y + dt * v2.vy
    };
  }

  function sampleNoise(noise, width, height, x, y) {
    var ix = Math.max(0, Math.min(width - 1, Math.round(x)));
    var iy = Math.max(0, Math.min(height - 1, Math.round(y)));
    return noise[iy * width + ix];
  }

  /**
   * Compute Line Integral Convolution (LIC) luminance buffer in [0, 255].
   */
  function computeLIC(width, height, noise, poles, halfLen, phase) {
    var L = Math.max(1, halfLen | 0);
    var kernel = computeHannKernel(L, phase);
    var out = new Uint8ClampedArray(width * height);

    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        var acc = kernel[L] * sampleNoise(noise, width, height, x, y);

        // Forward RK2 streamline
        var fx = x;
        var fy = y;
        for (var s = 1; s <= L; s++) {
          var fNext = rk2Step(fx, fy, 1.0, poles);
          fx = fNext.x;
          fy = fNext.y;
          acc += kernel[L + s] * sampleNoise(noise, width, height, fx, fy);
        }

        // Backward RK2 streamline
        var bx = x;
        var by = y;
        for (var b = 1; b <= L; b++) {
          var bNext = rk2Step(bx, by, -1.0, poles);
          bx = bNext.x;
          by = bNext.y;
          acc += kernel[L - b] * sampleNoise(noise, width, height, bx, by);
        }

        out[y * width + x] = Math.max(0, Math.min(255, Math.round(acc)));
      }
    }
    return out;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    width: 240,
    height: 180,
    noise: null,
    poles: [
      { x: 80, y: 90, type: "vortex", strength: 1.0 },
      { x: 160, y: 90, type: "sink", strength: 1.0 }
    ],
    poleType: "vortex",
    halfLen: 10,
    phase: 0,
    animating: false,
    rafId: null
  };

  function renderLIC() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("lic-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = state.width;
    var h = state.height;
    var lic = computeLIC(w, h, state.noise, state.poles, state.halfLen, state.phase);
    var img = ctx.createImageData(w, h);
    for (var i = 0; i < lic.length; i++) {
      var v = lic[i];
      img.data[i * 4] = Math.min(255, Math.round(v * 0.75));
      img.data[i * 4 + 1] = Math.min(255, Math.round(v * 0.92));
      img.data[i * 4 + 2] = Math.min(255, v + 20);
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);

    for (var p = 0; p < state.poles.length; p++) {
      var pole = state.poles[p];
      ctx.fillStyle = pole.type === "vortex" ? "#38bdf8" : pole.type === "sink" ? "#ef4444" : "#22c55e";
      ctx.beginPath();
      ctx.arc(pole.x, pole.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function animateLoop() {
    if (!state.animating || !state.modalEl) return;
    state.phase = (state.phase + 0.04) % 1.0;
    renderLIC();
    state.rafId = requestAnimationFrame(animateLoop);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.noise = createWhiteNoise(state.width, state.height, 2026);

    var modal = document.createElement("div");
    modal.className = "lic-modal";
    modal.innerHTML =
      '<div class="lic-panel">' +
      '  <div class="lic-header">' +
      '    <h2 class="lic-title">2D Vector-Field LIC Visualizer</h2>' +
      '    <button class="lic-close-btn" id="lic-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="lic-body">' +
      '    <canvas id="lic-canvas" width="240" height="180"></canvas>' +
      '    <div class="lic-controls">' +
      '      <div class="lic-group">' +
      '        <div class="lic-label">Click Canvas to Place Pole</div>' +
      '        <button class="lic-btn lic-active" data-pole="vortex">Vortex Pole</button>' +
      '        <button class="lic-btn" data-pole="source">Source Pole</button>' +
      '        <button class="lic-btn" data-pole="sink">Sink Pole</button>' +
      "      </div>" +
      '      <div class="lic-group">' +
      '        <div class="lic-row"><span>Kernel Half-Len</span><span id="lic-len-val">10</span></div>' +
      '        <input class="lic-slider" id="lic-len" type="range" min="4" max="20" step="1" value="10">' +
      '        <button class="lic-btn" id="lic-anim-btn">Toggle Phase Animation</button>' +
      '        <button class="lic-btn" id="lic-clear-btn">Clear Poles</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="lic-stats"><span>RK2 Streamline + Hann Kernel</span><span>Click canvas to add poles</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    var canvas = document.getElementById("lic-canvas");
    canvas.addEventListener("click", function (e) {
      var rect = canvas.getBoundingClientRect();
      var x = ((e.clientX - rect.left) / rect.width) * state.width;
      var y = ((e.clientY - rect.top) / rect.height) * state.height;
      state.poles.push({ x: x, y: y, type: state.poleType, strength: 1.0 });
      renderLIC();
    });

    var poleBtns = modal.querySelectorAll(".lic-btn[data-pole]");
    poleBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        poleBtns.forEach(function (b) {
          b.classList.remove("lic-active");
        });
        btn.classList.add("lic-active");
        state.poleType = btn.getAttribute("data-pole");
      });
    });

    document.getElementById("lic-len").addEventListener("input", function (e) {
      state.halfLen = parseInt(e.target.value, 10);
      document.getElementById("lic-len-val").textContent = String(state.halfLen);
      renderLIC();
    });

    document.getElementById("lic-anim-btn").addEventListener("click", function () {
      state.animating = !state.animating;
      if (state.animating) animateLoop();
    });

    document.getElementById("lic-clear-btn").addEventListener("click", function () {
      state.poles = [];
      renderLIC();
    });

    document.getElementById("lic-close-btn").addEventListener("click", closeModal);
    renderLIC();
  }

  function closeModal() {
    state.animating = false;
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    createWhiteNoise: createWhiteNoise,
    computeHannKernel: computeHannKernel,
    evaluateVectorField: evaluateVectorField,
    rk2Step: rk2Step,
    computeLIC: computeLIC,
    openModal: openModal,
    closeModal: closeModal
  };
});

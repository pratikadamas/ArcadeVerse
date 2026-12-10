(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKelvinShipWake = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var KELVIN_HALF_ANGLE_RAD = Math.asin(1.0 / 3.0);
  var KELVIN_HALF_ANGLE_DEG = (KELVIN_HALF_ANGLE_RAD * 180.0) / Math.PI;

  function computeWakeCuspHalfAngleDeg(froude) {
    var fr = Math.max(0.05, froude || 0.4);
    if (fr <= 0.5) return KELVIN_HALF_ANGLE_DEG;
    return Math.max(6.0, KELVIN_HALF_ANGLE_DEG * (0.5 / fr) * 1.15);
  }

  function evaluateWakeElevation(x, y, froude, phase) {
    if (x <= 0.5) return 0;
    var cuspRad = (computeWakeCuspHalfAngleDeg(froude) * Math.PI) / 180.0;
    var angle = Math.abs(Math.atan2(y, x));
    if (angle > cuspRad * 1.15) return 0;

    var r = Math.sqrt(x * x + y * y);
    var k = 1.0 / Math.max(0.2, froude * froude);
    var transverse = Math.cos(k * x * 0.35 - (phase || 0));
    var divergent = Math.cos(k * (x * Math.cos(cuspRad) + Math.abs(y) * Math.sin(cuspRad)) * 0.5 - (phase || 0));
    var env = Math.exp(-Math.pow(angle / cuspRad, 4)) / Math.sqrt(Math.max(1.0, r * 0.08));
    return (transverse * 0.55 + divergent * 0.45) * env;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    froude: 0.45,
    phase: 0,
    rafId: null
  };

  function renderWake() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("ksw-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = 200;
    var h = 150;
    state.phase += 0.12;

    var off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    var offCtx = off.getContext("2d");
    var img = offCtx.createImageData(w, h);

    for (var py = 0; py < h; py++) {
      for (var px = 0; px < w; px++) {
        var idx = (py * w + px) * 4;
        var wx = px - 30;
        var wy = py - h * 0.5;
        var elev = evaluateWakeElevation(wx, wy, state.froude, state.phase);
        var norm = Math.max(-1, Math.min(1, elev * 1.8));
        img.data[idx] = Math.round(12 + Math.max(0, norm) * 200);
        img.data[idx + 1] = Math.round(40 + Math.max(0, norm) * 190);
        img.data[idx + 2] = Math.round(90 + (norm + 1) * 80);
        img.data[idx + 3] = 255;
      }
    }
    offCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

    var statsEl = document.getElementById("ksw-stats-text");
    if (statsEl) {
      statsEl.textContent =
        "Cusp Half-Angle: " +
        computeWakeCuspHalfAngleDeg(state.froude).toFixed(2) +
        " deg | Fr: " +
        state.froude.toFixed(2);
    }
    state.rafId = requestAnimationFrame(renderWake);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    var modal = document.createElement("div");
    modal.className = "ksw-modal";
    modal.innerHTML =
      '<div class="ksw-panel">' +
      '  <div class="ksw-header">' +
      '    <h2 class="ksw-title">2D Kelvin Ship-Wake Dispersion Visualizer</h2>' +
      '    <button class="ksw-close-btn" id="ksw-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="ksw-body">' +
      '    <canvas id="ksw-canvas" width="400" height="300"></canvas>' +
      '    <div class="ksw-controls">' +
      '      <div class="ksw-group">' +
      '        <div class="ksw-row"><span>Froude Number (Fr)</span><span class="ksw-val" id="ksw-fr-val">0.45</span></div>' +
      '        <input class="ksw-slider" id="ksw-fr" type="range" min="0.2" max="2.5" step="0.05" value="0.45">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="ksw-stats"><span id="ksw-stats-text">Ready</span><span>arcsin(1/3) = 19.47 deg</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("ksw-fr").addEventListener("input", function (e) {
      state.froude = parseFloat(e.target.value);
      document.getElementById("ksw-fr-val").textContent = state.froude.toFixed(2);
    });
    document.getElementById("ksw-close-btn").addEventListener("click", closeModal);
    renderWake();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    KELVIN_HALF_ANGLE_DEG: KELVIN_HALF_ANGLE_DEG,
    computeWakeCuspHalfAngleDeg: computeWakeCuspHalfAngleDeg,
    evaluateWakeElevation: evaluateWakeElevation,
    openModal: openModal,
    closeModal: closeModal
  };
});

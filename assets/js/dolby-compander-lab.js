(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDolbyCompanderLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function linearToDb(x) {
    return 20.0 * Math.log10(Math.max(1e-6, Math.abs(x)));
  }

  /**
   * Monotonic sliding-band corner frequency in Hz as a function of envelope dB.
   */
  function computeSlidingCornerHz(envDb, mode) {
    var clamped = Math.max(-60, Math.min(0, isFinite(envDb) ? envDb : -60));
    var norm = (clamped + 60) / 60; // 0 at -60dB, 1 at 0dB
    var minHz = mode === "C" ? 400 : 800;
    var maxHz = 8000;
    return minHz + norm * (maxHz - minHz);
  }

  function computeBoostGain(envDb, mode) {
    var clamped = Math.max(-60, Math.min(0, isFinite(envDb) ? envDb : -60));
    var norm = 1.0 - (clamped + 60) / 60; // 1 at quiet, 0 at loud
    var maxGain = mode === "C" ? 2.5 : 1.2;
    return maxGain * norm;
  }

  function encodeDolbyBuffer(input, sampleRate, mode) {
    var sr = sampleRate || 48000;
    var out = new Float32Array(input.length);
    var lp = 0;
    var env = 0;

    for (var i = 0; i < input.length; i++) {
      var x = isFinite(input[i]) ? input[i] : 0;
      var absX = Math.abs(x);
      env = absX > env ? 0.1 * absX + 0.9 * env : 0.002 * absX + 0.998 * env;
      var envDb = linearToDb(env);
      var fc = computeSlidingCornerHz(envDb, mode);
      var alpha = Math.min(0.95, (2.0 * Math.PI * fc) / sr);
      lp = lp + alpha * (x - lp);
      var hp = x - lp;
      var g = computeBoostGain(envDb, mode);
      out[i] = x + g * hp;
    }
    return out;
  }

  function decodeDolbyBuffer(encoded, sampleRate, mode, mistrackDb) {
    var sr = sampleRate || 48000;
    var out = new Float32Array(encoded.length);
    var lp = 0;
    var env = 0;
    var misFactor = Math.pow(10, (mistrackDb || 0) / 20.0);

    for (var i = 0; i < encoded.length; i++) {
      var y = isFinite(encoded[i]) ? encoded[i] : 0;
      var absY = Math.abs(y);
      env = absY > env ? 0.1 * absY + 0.9 * env : 0.002 * absY + 0.998 * env;
      var envDb = linearToDb(env * misFactor);
      var fc = computeSlidingCornerHz(envDb, mode);
      var alpha = Math.min(0.95, (2.0 * Math.PI * fc) / sr);
      var g = computeBoostGain(envDb, mode);

      // Exact algebraic inverse of y = x + g * (x - (lp + alpha*(x - lp)))
      var denom = 1.0 + g * (1.0 - alpha);
      var x = (y + g * (1.0 - alpha) * lp) / denom;
      lp = lp + alpha * (x - lp);
      out[i] = x;
    }
    return out;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    mode: "B",
    inputDb: -24,
    mistrackDb: 0
  };

  function drawResponse() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("dcl-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var fc = computeSlidingCornerHz(state.inputDb, state.mode);
    var boost = computeBoostGain(state.inputDb, state.mode);

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (var px = 0; px < w; px++) {
      var freq = 100 * Math.pow(200, px / w);
      var resp = 1.0 + boost * (freq / (freq + fc));
      var db = 20 * Math.log10(resp);
      var py = h - 30 - (db / 14) * (h - 60);
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    var statsEl = document.getElementById("dcl-stats-text");
    if (statsEl) {
      statsEl.textContent =
        "Dolby-" + state.mode + " | Corner: " + Math.round(fc) + " Hz | Mistrack: " + state.mistrackDb + " dB";
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    var modal = document.createElement("div");
    modal.className = "dcl-modal";
    modal.innerHTML =
      '<div class="dcl-panel">' +
      '  <div class="dcl-header">' +
      '    <h2 class="dcl-title">Dolby-B/C Sliding-Band Compander Lab</h2>' +
      '    <button class="dcl-close-btn" id="dcl-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="dcl-body">' +
      '    <canvas id="dcl-canvas" width="400" height="220"></canvas>' +
      '    <div class="dcl-controls">' +
      '      <div class="dcl-group">' +
      '        <div class="dcl-btn-row">' +
      '          <button class="dcl-btn dcl-active" data-m="B">Dolby-B</button>' +
      '          <button class="dcl-btn" data-m="C">Dolby-C</button>' +
      "        </div>" +
      '        <div class="dcl-row"><span>Input Level (dB)</span><span class="dcl-val" id="dcl-in-val">-24</span></div>' +
      '        <input class="dcl-slider" id="dcl-in" type="range" min="-60" max="0" value="-24">' +
      '        <div class="dcl-row"><span>Mistrack (dB)</span><span class="dcl-val" id="dcl-mis-val">0</span></div>' +
      '        <input class="dcl-slider" id="dcl-mis" type="range" min="-6" max="6" step="1" value="0">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="dcl-stats"><span id="dcl-stats-text">Ready</span><span>Sliding-Band Pre-Emphasis</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    modal.querySelectorAll(".dcl-btn[data-m]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        modal.querySelectorAll(".dcl-btn[data-m]").forEach(function (b) {
          b.classList.remove("dcl-active");
        });
        btn.classList.add("dcl-active");
        state.mode = btn.getAttribute("data-m");
        drawResponse();
      });
    });

    document.getElementById("dcl-in").addEventListener("input", function (e) {
      state.inputDb = parseInt(e.target.value, 10);
      document.getElementById("dcl-in-val").textContent = String(state.inputDb);
      drawResponse();
    });
    document.getElementById("dcl-mis").addEventListener("input", function (e) {
      state.mistrackDb = parseInt(e.target.value, 10);
      document.getElementById("dcl-mis-val").textContent = String(state.mistrackDb);
      drawResponse();
    });
    document.getElementById("dcl-close-btn").addEventListener("click", closeModal);
    drawResponse();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    computeSlidingCornerHz: computeSlidingCornerHz,
    encodeDolbyBuffer: encodeDolbyBuffer,
    decodeDolbyBuffer: decodeDolbyBuffer,
    openModal: openModal,
    closeModal: closeModal
  };
});

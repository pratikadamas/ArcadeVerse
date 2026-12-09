(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeWavefolderBuchlaSynth = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /**
   * Odd-symmetric Lockhart-inspired wavefolder stage.
   * Preserves f(-x) === -f(x), f(0) === 0, and [-1, 1] bounds.
   */
  function lockhartFoldStage(x, drive) {
    var d = typeof drive === "number" ? drive : 2.0;
    return Math.sin(x * d);
  }

  /**
   * Multi-stage wavefolder cascade.
   */
  function multiStageWavefolder(x, drive, stages) {
    var count = Math.max(1, (stages || 3) | 0);
    var v = x;
    for (var s = 0; s < count; s++) {
      v = lockhartFoldStage(v, drive);
    }
    return Math.max(-1.0, Math.min(1.0, v));
  }

  /**
   * Optocoupler Vactrol slow RC-decay envelope.
   */
  function vactrolEnvelope(length, sampleRate, decaySec) {
    var env = new Float32Array(length);
    var atkSamples = Math.max(1, Math.floor(sampleRate * 0.004));
    var tau = Math.max(0.02, decaySec || 0.35) * sampleRate;
    for (var i = 0; i < length; i++) {
      if (i < atkSamples) {
        env[i] = i / atkSamples;
      } else {
        env[i] = Math.exp(-(i - atkSamples) / tau);
      }
    }
    return env;
  }

  function renderWavefolderNote(freq, durationSec, sampleRate, opts) {
    var sr = sampleRate || 44100;
    var dur = durationSec || 0.6;
    var n = Math.max(1, Math.floor(sr * dur));
    var o = opts || {};
    var drive = typeof o.drive === "number" ? o.drive : 2.2;
    var stages = typeof o.stages === "number" ? o.stages : 3;
    var decay = typeof o.decay === "number" ? o.decay : 0.35;

    var env = vactrolEnvelope(n, sr, decay);
    var out = new Float32Array(n);
    var lp = 0;
    for (var i = 0; i < n; i++) {
      var osc = Math.sin((2.0 * Math.PI * (freq || 110) * i) / sr);
      var folded = multiStageWavefolder(osc * (0.4 + 0.6 * env[i]), drive, stages);
      // Vactrol LPG couples cutoff with envelope
      var alpha = 0.08 + 0.72 * env[i];
      lp = lp + alpha * (folded - lp);
      out[i] = lp * env[i];
    }
    return out;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    drive: 2.2,
    stages: 3,
    decay: 0.35,
    audioCtx: null
  };

  function drawTransferAndWave() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("wbs-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var px = 0; px < w; px++) {
      var x = Math.sin((px / w) * Math.PI * 2);
      var y = multiStageWavefolder(x, state.drive, state.stages);
      var py = h * 0.5 - y * (h * 0.4);
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  function playNote() {
    if (typeof window === "undefined") return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!state.audioCtx) state.audioCtx = new Ctx();
    if (state.audioCtx.state === "suspended") state.audioCtx.resume();

    var sr = state.audioCtx.sampleRate;
    var data = renderWavefolderNote(110, 0.7, sr, {
      drive: state.drive,
      stages: state.stages,
      decay: state.decay
    });
    var buf = state.audioCtx.createBuffer(1, data.length, sr);
    buf.getChannelData(0).set(data);
    var src = state.audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(state.audioCtx.destination);
    src.start();
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    var modal = document.createElement("div");
    modal.className = "wbs-modal";
    modal.innerHTML =
      '<div class="wbs-panel">' +
      '  <div class="wbs-header">' +
      '    <h2 class="wbs-title">West-Coast Lockhart Wavefolder &amp; Vactrol LPG</h2>' +
      '    <button class="wbs-close-btn" id="wbs-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="wbs-body">' +
      '    <canvas id="wbs-canvas" width="400" height="220"></canvas>' +
      '    <div class="wbs-controls">' +
      '      <div class="wbs-group">' +
      '        <div class="wbs-row"><span>Fold Drive</span><span class="wbs-val" id="wbs-drv-val">2.2</span></div>' +
      '        <input class="wbs-slider" id="wbs-drv" type="range" min="1.0" max="5.0" step="0.1" value="2.2">' +
      '        <div class="wbs-row"><span>Stages</span><span class="wbs-val" id="wbs-stg-val">3</span></div>' +
      '        <input class="wbs-slider" id="wbs-stg" type="range" min="1" max="5" step="1" value="3">' +
      '        <div class="wbs-row"><span>Vactrol Decay (s)</span><span class="wbs-val" id="wbs-dec-val">0.35</span></div>' +
      '        <input class="wbs-slider" id="wbs-dec" type="range" min="0.1" max="1.0" step="0.05" value="0.35">' +
      '        <button class="wbs-btn" id="wbs-play-btn">Strike Vactrol LPG</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="wbs-stats"><span>Odd-Symmetric Lockhart Folding</span><span>RC Vactrol Decay</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("wbs-drv").addEventListener("input", function (e) {
      state.drive = parseFloat(e.target.value);
      document.getElementById("wbs-drv-val").textContent = state.drive.toFixed(1);
      drawTransferAndWave();
    });
    document.getElementById("wbs-stg").addEventListener("input", function (e) {
      state.stages = parseInt(e.target.value, 10);
      document.getElementById("wbs-stg-val").textContent = String(state.stages);
      drawTransferAndWave();
    });
    document.getElementById("wbs-dec").addEventListener("input", function (e) {
      state.decay = parseFloat(e.target.value);
      document.getElementById("wbs-dec-val").textContent = state.decay.toFixed(2);
    });
    document.getElementById("wbs-play-btn").addEventListener("click", playNote);
    document.getElementById("wbs-close-btn").addEventListener("click", closeModal);
    drawTransferAndWave();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    lockhartFoldStage: lockhartFoldStage,
    multiStageWavefolder: multiStageWavefolder,
    vactrolEnvelope: vactrolEnvelope,
    renderWavefolderNote: renderWavefolderNote,
    openModal: openModal,
    closeModal: closeModal
  };
});

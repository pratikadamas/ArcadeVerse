(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePhysicalReedClarinet = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function reedApertureNonlinear(deltaP, stiffness, offset) {
    var k = typeof stiffness === "number" ? stiffness : 0.72;
    var b = typeof offset === "number" ? offset : 0.68;
    var r = b - k * deltaP - 0.12 * deltaP * deltaP * deltaP;
    if (r > 1.0) return 1.0;
    if (r < -1.0) return -1.0;
    return r;
  }

  function createReedClarinet(freq, sampleRate, opts) {
    var sr = sampleRate || 44100;
    var f0 = Math.max(80, Math.min(2000, freq || 220));
    var o = opts || {};
    var halfLen = Math.max(4, Math.round(sr / (4 * f0)) - 1);
    return {
      freq: f0,
      sampleRate: sr,
      fwdLine: new Float32Array(halfLen),
      bwdLine: new Float32Array(halfLen),
      idx: 0,
      bellState: 0,
      registerKey: !!o.registerKey,
      mouthPressure: typeof o.mouthPressure === "number" ? o.mouthPressure : 0.65,
      reedStiffness: typeof o.reedStiffness === "number" ? o.reedStiffness : 0.72,
      bellDamping: typeof o.bellDamping === "number" ? o.bellDamping : 0.35
    };
  }

  function stepReedClarinet(cl, env) {
    var len = cl.fwdLine.length;
    var i = cl.idx;

    var pFwdOut = cl.fwdLine[i];
    // Phase-inverting open-bell reflection lowpass
    cl.bellState = (1.0 - cl.bellDamping) * pFwdOut + cl.bellDamping * cl.bellState;
    var bellRefl = -0.96 * cl.bellState;

    cl.bwdLine[i] = bellRefl;
    var pBwdOut = cl.bwdLine[(i + 1) % len];

    var pMouth = cl.mouthPressure * env + (Math.random() * 2 - 1) * 0.015;
    var deltaP = pBwdOut - pMouth;
    var refl = reedApertureNonlinear(deltaP, cl.reedStiffness, 0.68);
    var pFwdIn = pMouth + deltaP * refl;
    if (pFwdIn > 1.0) pFwdIn = 1.0;
    if (pFwdIn < -1.0) pFwdIn = -1.0;

    cl.fwdLine[i] = pFwdIn;
    cl.idx = (i + 1) % len;

    var out = pFwdOut - cl.bellState * 0.45;
    return Math.max(-1.0, Math.min(1.0, out));
  }

  function renderReedClarinet(freq, durationSec, sampleRate, opts) {
    var sr = sampleRate || 44100;
    var dur = durationSec || 0.5;
    var n = Math.max(1, Math.floor(sr * dur));
    var cl = createReedClarinet(freq, sr, opts);
    var out = new Float32Array(n);
    var atk = Math.max(1, Math.floor(sr * 0.03));
    var rel = Math.max(1, Math.floor(sr * 0.07));
    for (var i = 0; i < n; i++) {
      var env = 1.0;
      if (i < atk) env = i / atk;
      else if (i > n - rel) env = Math.max(0, (n - i) / rel);
      out[i] = stepReedClarinet(cl, env);
    }
    return out;
  }

  function computeHarmonicProfile(signal, sampleRate, f0, maxHarmonic) {
    var nMax = maxHarmonic || 6;
    var start = Math.floor(signal.length * 0.25);
    var len = signal.length - start;
    var mags = [];
    for (var h = 1; h <= nMax; h++) {
      var omega = (2.0 * Math.PI * f0 * h) / sampleRate;
      var re = 0;
      var im = 0;
      for (var i = 0; i < len; i++) {
        var s = signal[start + i];
        re += s * Math.cos(omega * i);
        im -= s * Math.sin(omega * i);
      }
      mags.push(Math.sqrt(re * re + im * im) / len);
    }
    return mags;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    mouthPressure: 0.65,
    reedStiffness: 0.72,
    audioCtx: null
  };

  function drawPhasePlot() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("prc-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var buf = renderReedClarinet(220, 0.25, 44100, {
      mouthPressure: state.mouthPressure,
      reedStiffness: state.reedStiffness
    });

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    var start = Math.floor(buf.length * 0.4);
    for (var i = 0; i < 600 && start + i + 1 < buf.length; i++) {
      var x = w * 0.5 + buf[start + i] * (w * 0.4);
      var y = h * 0.5 - (buf[start + i + 1] - buf[start + i]) * (h * 2.5);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function playClarinet() {
    if (typeof window === "undefined") return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!state.audioCtx) state.audioCtx = new Ctx();
    if (state.audioCtx.state === "suspended") state.audioCtx.resume();

    var sr = state.audioCtx.sampleRate;
    var data = renderReedClarinet(220, 0.6, sr, {
      mouthPressure: state.mouthPressure,
      reedStiffness: state.reedStiffness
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
    modal.className = "prc-modal";
    modal.innerHTML =
      '<div class="prc-panel">' +
      '  <div class="prc-header">' +
      '    <h2 class="prc-title">Physical-Modeling Single-Reed Clarinet</h2>' +
      '    <button class="prc-close-btn" id="prc-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="prc-body">' +
      '    <canvas id="prc-canvas" width="380" height="220"></canvas>' +
      '    <div class="prc-controls">' +
      '      <div class="prc-group">' +
      '        <div class="prc-row"><span>Mouth Pressure</span><span class="prc-val" id="prc-mp-val">0.65</span></div>' +
      '        <input class="prc-slider" id="prc-mp" type="range" min="0.2" max="1.0" step="0.02" value="0.65">' +
      '        <div class="prc-row"><span>Reed Stiffness</span><span class="prc-val" id="prc-rs-val">0.72</span></div>' +
      '        <input class="prc-slider" id="prc-rs" type="range" min="0.3" max="1.1" step="0.02" value="0.72">' +
      '        <button class="prc-btn" id="prc-play-btn">Play Clarinet Note</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="prc-stats"><span>Coupled Bidirectional Bore</span><span>Odd-Harmonic Reflection</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("prc-mp").addEventListener("input", function (e) {
      state.mouthPressure = parseFloat(e.target.value);
      document.getElementById("prc-mp-val").textContent = state.mouthPressure.toFixed(2);
      drawPhasePlot();
    });
    document.getElementById("prc-rs").addEventListener("input", function (e) {
      state.reedStiffness = parseFloat(e.target.value);
      document.getElementById("prc-rs-val").textContent = state.reedStiffness.toFixed(2);
      drawPhasePlot();
    });
    document.getElementById("prc-play-btn").addEventListener("click", playClarinet);
    document.getElementById("prc-close-btn").addEventListener("click", closeModal);
    drawPhasePlot();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    reedApertureNonlinear: reedApertureNonlinear,
    createReedClarinet: createReedClarinet,
    stepReedClarinet: stepReedClarinet,
    renderReedClarinet: renderReedClarinet,
    computeHarmonicProfile: computeHarmonicProfile,
    openModal: openModal,
    closeModal: closeModal
  };
});

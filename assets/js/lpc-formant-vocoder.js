(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLpcFormantVocoder = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function autocorrelation(signal, order) {
    var r = new Float64Array(order + 1);
    var n = signal.length;
    for (var lag = 0; lag <= order; lag++) {
      var sum = 0;
      for (var i = 0; i < n - lag; i++) {
        sum += signal[i] * signal[i + lag];
      }
      r[lag] = sum;
    }
    return r;
  }

  /**
   * Levinson-Durbin recursion solving Toeplitz autocorrelation equations.
   * Returns { a: Float64Array(order+1), k: Float64Array(order), error }
   */
  function levinsonDurbin(r, order) {
    var p = order || 10;
    var a = new Float64Array(p + 1);
    var aPrev = new Float64Array(p + 1);
    var k = new Float64Array(p);
    a[0] = 1.0;

    if (r[0] <= 1e-12) {
      return { a: a, k: k, error: 0 };
    }

    var err = r[0];
    for (var i = 1; i <= p; i++) {
      var acc = r[i];
      for (var j = 1; j < i; j++) {
        acc += aPrev[j] * r[i - j];
      }
      var ki = -acc / err;
      // Stability clamping: |k_i| < 1
      if (ki > 0.999) ki = 0.999;
      if (ki < -0.999) ki = -0.999;
      k[i - 1] = ki;

      a[i] = ki;
      for (var j2 = 1; j2 < i; j2++) {
        a[j2] = aPrev[j2] + ki * aPrev[i - j2];
      }
      err *= 1.0 - ki * ki;
      if (err <= 1e-12) err = 1e-12;

      for (var m = 1; m <= i; m++) {
        aPrev[m] = a[m];
      }
    }
    return { a: a, k: k, error: err };
  }

  /**
   * All-pole IIR synthesis filter: y[n] = gain * x[n] - sum_{i=1..p} a[i] * y[n-i]
   */
  function synthesizeAllPole(excitation, a, gain) {
    var g = typeof gain === "number" ? gain : 1.0;
    var p = a.length - 1;
    var out = new Float32Array(excitation.length);
    for (var n = 0; n < excitation.length; n++) {
      var y = g * excitation[n];
      for (var i = 1; i <= p; i++) {
        if (n - i >= 0) {
          y -= a[i] * out[n - i];
        }
      }
      out[n] = Math.max(-1.0, Math.min(1.0, y));
    }
    return out;
  }

  function generateBuzzExcitation(length, sampleRate, pitchHz) {
    var out = new Float32Array(length);
    var period = Math.max(2, Math.round(sampleRate / Math.max(40, pitchHz)));
    for (var i = 0; i < length; i++) {
      out[i] = i % period === 0 ? 0.8 : -0.02;
    }
    return out;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    pitchHz: 120,
    vowel: "a",
    audioCtx: null
  };

  var VOWELS = {
    a: [730, 1090, 2440],
    i: [270, 2290, 3010],
    u: [300, 870, 2240]
  };

  function buildVowelLpc(vowelKey) {
    var sr = 8000;
    var f = VOWELS[vowelKey] || VOWELS.a;
    var sig = new Float32Array(256);
    for (var n = 0; n < sig.length; n++) {
      var t = n / sr;
      sig[n] =
        0.5 * Math.sin(2 * Math.PI * f[0] * t) * Math.exp(-t * 15) +
        0.3 * Math.sin(2 * Math.PI * f[1] * t) * Math.exp(-t * 20) +
        0.2 * Math.sin(2 * Math.PI * f[2] * t) * Math.exp(-t * 25);
    }
    var r = autocorrelation(sig, 10);
    return levinsonDurbin(r, 10);
  }

  function drawSpectrum() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("lpc-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var lpc = buildVowelLpc(state.vowel);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var px = 0; px < w; px++) {
      var omega = (px / w) * Math.PI;
      var re = 1.0;
      var im = 0.0;
      for (var k = 1; k < lpc.a.length; k++) {
        re += lpc.a[k] * Math.cos(k * omega);
        im -= lpc.a[k] * Math.sin(k * omega);
      }
      var mag = 1.0 / Math.max(0.05, Math.sqrt(re * re + im * im));
      var db = Math.min(1, Math.max(0, Math.log10(mag + 1) / 1.5));
      var py = h - 16 - db * (h - 32);
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  function playRobotic() {
    if (typeof window === "undefined") return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!state.audioCtx) state.audioCtx = new Ctx();
    if (state.audioCtx.state === "suspended") state.audioCtx.resume();

    var sr = state.audioCtx.sampleRate;
    var lpc = buildVowelLpc(state.vowel);
    var exc = generateBuzzExcitation(Math.floor(sr * 0.45), sr, state.pitchHz);
    var synth = synthesizeAllPole(exc, lpc.a, 0.4);

    var buf = state.audioCtx.createBuffer(1, synth.length, sr);
    buf.getChannelData(0).set(synth);
    var src = state.audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(state.audioCtx.destination);
    src.start();
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "lpc-modal";
    modal.innerHTML =
      '<div class="lpc-panel">' +
      '  <div class="lpc-header">' +
      '    <h2 class="lpc-title">LPC-10 Robotic Speech Formant Vocoder</h2>' +
      '    <button class="lpc-close-btn" id="lpc-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="lpc-body">' +
      '    <canvas id="lpc-canvas" width="420" height="220"></canvas>' +
      '    <div class="lpc-controls">' +
      '      <div class="lpc-group">' +
      '        <div class="lpc-row"><span>Pitch (Hz)</span><span class="lpc-val" id="lpc-p-val">120</span></div>' +
      '        <input class="lpc-slider" id="lpc-pitch" type="range" min="70" max="260" value="120">' +
      '        <div class="lpc-btn-row">' +
      '          <button class="lpc-btn lpc-active" data-v="a">/a/</button>' +
      '          <button class="lpc-btn" data-v="i">/i/</button>' +
      '          <button class="lpc-btn" data-v="u">/u/</button>' +
      "        </div>" +
      '        <button class="lpc-btn lpc-btn-primary" id="lpc-play-btn">Synthesize Formant</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="lpc-stats"><span>Levinson-Durbin Order 10</span><span>|k_i| &lt; 1 Stability Clamped</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("lpc-pitch").addEventListener("input", function (e) {
      state.pitchHz = parseInt(e.target.value, 10);
      document.getElementById("lpc-p-val").textContent = String(state.pitchHz);
    });
    modal.querySelectorAll(".lpc-btn[data-v]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        modal.querySelectorAll(".lpc-btn[data-v]").forEach(function (b) {
          b.classList.remove("lpc-active");
        });
        btn.classList.add("lpc-active");
        state.vowel = btn.getAttribute("data-v");
        drawSpectrum();
      });
    });
    document.getElementById("lpc-play-btn").addEventListener("click", playRobotic);
    document.getElementById("lpc-close-btn").addEventListener("click", closeModal);
    drawSpectrum();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    autocorrelation: autocorrelation,
    levinsonDurbin: levinsonDurbin,
    synthesizeAllPole: synthesizeAllPole,
    generateBuzzExcitation: generateBuzzExcitation,
    openModal: openModal,
    closeModal: closeModal
  };
});

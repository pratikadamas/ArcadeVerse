(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDoubleReedWaveguide = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeKellyLochbaumReflection(z1, z2) {
    var a = Number.isFinite(z1) ? Math.max(0, z1) : 1;
    var b = Number.isFinite(z2) ? Math.max(0, z2) : 1;
    var sum = a + b;
    if (sum <= 1e-12) return 0;
    var k = (a - b) / sum;
    return Math.max(-1, Math.min(1, k));
  }

  function evaluateReedReflection(pressureDiff, stiffness) {
    var dp = Number.isFinite(pressureDiff) ? pressureDiff : 0;
    var stiff = Number.isFinite(stiffness) ? Math.max(0.05, Math.min(2.0, stiffness)) : 0.7;
    var x = dp * stiff;
    var r = 0.7 - 0.35 * Math.tanh(x * 2.2);
    return Math.max(-0.98, Math.min(0.98, r));
  }

  function createConicalBore(sampleRate, baseFreqHz, registerOpen) {
    var sr = sampleRate || 44100;
    var freq = Math.max(55, Math.min(1760, baseFreqHz || 220));
    var effectiveFreq = registerOpen ? freq * 2 : freq;
    var totalSamples = Math.max(8, Math.round(sr / effectiveFreq));
    var seg1Len = Math.max(4, Math.floor(totalSamples * 0.5));
    var seg2Len = Math.max(4, totalSamples - seg1Len);

    var fwd1 = new Float32Array(seg1Len);
    var bwd1 = new Float32Array(seg1Len);
    var fwd2 = new Float32Array(seg2Len);
    var bwd2 = new Float32Array(seg2Len);
    var idx1 = 0;
    var idx2 = 0;
    var lpState = 0;

    // Conical flare impedance ratio gives bounded scattering k
    var kJunction = computeKellyLochbaumReflection(1.0, 2.4);

    return {
      effectiveFreq: effectiveFreq,
      totalSamples: totalSamples,
      kJunction: kJunction,
      step: function (mouthPressure, stiffness) {
        var b1Out = bwd1[idx1];
        var f1Out = fwd1[idx1];
        var b2Out = bwd2[idx2];
        var f2Out = fwd2[idx2];

        // Reed nonlinear reflection at mouthpiece
        var dp = mouthPressure - b1Out;
        var reedR = evaluateReedReflection(dp, stiffness);
        var f1In = mouthPressure * 0.5 + reedR * (b1Out - mouthPressure * 0.5);
        f1In = Math.max(-2.0, Math.min(2.0, f1In));

        // Kelly-Lochbaum conical scattering junction
        var w = kJunction * (f1Out - b2Out);
        var f2In = f1Out + w;
        var b1In = b2Out + w;

        // Bell open-end phase-inverting lowpass reflection
        lpState = lpState + 0.42 * (f2Out - lpState);
        var b2In = -0.78 * lpState;

        fwd1[idx1] = f1In;
        bwd1[idx1] = b1In;
        fwd2[idx2] = f2In;
        bwd2[idx2] = b2In;

        idx1 = (idx1 + 1) % seg1Len;
        idx2 = (idx2 + 1) % seg2Len;

        return Number.isFinite(f2Out) ? f2Out : 0;
      }
    };
  }

  function renderDoubleReed(length, sampleRate, opts) {
    var options = opts || {};
    var n = Math.max(64, Math.round(length || 44100));
    var sr = sampleRate || 44100;
    var breath = Math.max(0, Math.min(1.2, options.breath !== undefined ? options.breath : 0.72));
    var stiffness = Math.max(0.05, Math.min(2.0, options.stiffness !== undefined ? options.stiffness : 0.75));
    var freqHz = options.freqHz || 220;
    var registerOpen = Boolean(options.registerOpen);

    var bore = createConicalBore(sr, freqHz, registerOpen);
    var out = new Float32Array(n);

    for (var i = 0; i < n; i++) {
      var t = i / sr;
      var env = Math.min(1, t * 40) * Math.exp(-Math.max(0, t - (n / sr) * 0.75) * 12);
      var noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      var p = breath * env * (1 + 0.015 * noise);
      out[i] = bore.step(p, stiffness);
    }

    return {
      samples: out,
      effectiveFreq: bore.effectiveFreq,
      kJunction: bore.kJunction
    };
  }

  var modalEl = null;
  var audioCtx = null;

  function ensureAudioContext() {
    if (!audioCtx && typeof window !== 'undefined') {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    return audioCtx;
  }

  function playSamples(samples, sampleRate) {
    var ctx = ensureAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    var buf = ctx.createBuffer(1, samples.length, sampleRate);
    buf.getChannelData(0).set(samples);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
  }

  function drawWaveform(canvas, samples) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#0c111d';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    var viewLen = Math.min(samples.length, 2048);
    var start = Math.floor(samples.length * 0.25);
    for (var x = 0; x < w; x++) {
      var idx = start + Math.floor((x / w) * viewLen);
      var y = h / 2 - samples[idx] * (h * 0.4);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'drw-modal is-open';
    modalEl.innerHTML =
      '<div class="drw-dialog" role="dialog" aria-modal="true" aria-label="Double-Reed Waveguide Synth">' +
      '  <div class="drw-header">' +
      '    <h2>Conical-Bore Double-Reed Kelly-Lochbaum Synth</h2>' +
      '    <button type="button" class="drw-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="drw-controls">' +
      '    <label>Breath Pressure: <input type="range" id="drw-breath" min="0.2" max="1.1" step="0.05" value="0.72"></label>' +
      '    <label>Reed Stiffness: <input type="range" id="drw-stiff" min="0.2" max="1.8" step="0.05" value="0.75"></label>' +
      '    <label>Bore Pitch (Hz): <input type="range" id="drw-freq" min="110" max="440" step="10" value="220"></label>' +
      '    <label class="drw-check"><input type="checkbox" id="drw-reg"> Register Vent Open (+1 Octave)</label>' +
      '  </div>' +
      '  <div class="drw-actions">' +
      '    <button type="button" id="drw-play">Play Reed Tone</button>' +
      '  </div>' +
      '  <canvas id="drw-canvas" width="640" height="220"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#drw-canvas');
    var breathEl = modalEl.querySelector('#drw-breath');
    var stiffEl = modalEl.querySelector('#drw-stiff');
    var freqEl = modalEl.querySelector('#drw-freq');
    var regEl = modalEl.querySelector('#drw-reg');

    function trigger() {
      var sr = 44100;
      var res = renderDoubleReed(Math.floor(sr * 0.9), sr, {
        breath: parseFloat(breathEl.value),
        stiffness: parseFloat(stiffEl.value),
        freqHz: parseFloat(freqEl.value),
        registerOpen: regEl.checked
      });
      drawWaveform(canvas, res.samples);
      playSamples(res.samples, sr);
    }

    modalEl.querySelector('.drw-close').addEventListener('click', closeModal);
    modalEl.querySelector('#drw-play').addEventListener('click', trigger);
    trigger();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    computeKellyLochbaumReflection: computeKellyLochbaumReflection,
    evaluateReedReflection: evaluateReedReflection,
    createConicalBore: createConicalBore,
    renderDoubleReed: renderDoubleReed,
    openModal: openModal,
    closeModal: closeModal
  };
});

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSpringReverbChirp = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clampCoeff(a) {
    if (!Number.isFinite(a)) return 0;
    return Math.max(-0.995, Math.min(0.995, a));
  }

  function createAllpassSection(delaySamples, coeff) {
    var d = Math.max(1, Math.round(delaySamples || 1));
    var a = clampCoeff(coeff);
    var buffer = new Float32Array(d);
    var idx = 0;

    return {
      delaySamples: d,
      coeff: a,
      processSample: function (x) {
        var delayed = buffer[idx];
        var v = x - a * delayed;
        var y = delayed + a * v;
        buffer[idx] = v;
        idx = (idx + 1) % d;
        return Number.isFinite(y) ? y : 0;
      },
      reset: function () {
        buffer.fill(0);
        idx = 0;
      }
    };
  }

  function computeAllpassGroupDelay(a, omega) {
    var coeff = clampCoeff(a);
    var w = Number.isFinite(omega) ? omega : 0;
    var denom = 1 + 2 * coeff * Math.cos(w) + coeff * coeff;
    if (denom <= 1e-12) return 0;
    return (1 - coeff * coeff) / denom;
  }

  function generateSpringKick(length, sampleRate) {
    var n = Math.max(64, Math.round(length || 4096));
    var sr = sampleRate || 44100;
    var out = new Float32Array(n);
    var seed = 1337;
    function nextRand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0x100000000) * 2 - 1;
    }
    for (var i = 0; i < n; i++) {
      var t = i / sr;
      var env = Math.exp(-t * 28);
      var thump = Math.sin(2 * Math.PI * (140 * Math.exp(-t * 18) + 42) * t);
      var rattle = nextRand() * Math.exp(-t * 45);
      out[i] = (0.7 * thump + 0.45 * rattle) * env;
    }
    return out;
  }

  function renderSpringReverb(input, sampleRate, opts) {
    var options = opts || {};
    var sr = sampleRate || 44100;
    var dispersion = clampCoeff(options.dispersion !== undefined ? options.dispersion : -0.72);
    var feedback = Math.max(0, Math.min(0.92, options.feedback !== undefined ? options.feedback : 0.68));
    var mix = Math.max(0, Math.min(1, options.mix !== undefined ? options.mix : 0.65));
    var stages = Math.max(4, Math.min(64, Math.round(options.stages || 24)));
    var tankDelaySamples = Math.max(64, Math.round((options.tankMs || 38) * 0.001 * sr));

    var chain = [];
    for (var s = 0; s < stages; s++) {
      var d = 1 + (s % 3);
      chain.push(createAllpassSection(d, dispersion));
    }

    var tankBuffer = new Float32Array(tankDelaySamples);
    var tankIdx = 0;
    var lpState = 0;
    var lpAlpha = 0.35;

    var out = new Float32Array(input.length);
    for (var i = 0; i < input.length; i++) {
      var dry = input[i];
      var delayedTank = tankBuffer[tankIdx];
      lpState = lpState + lpAlpha * (delayedTank - lpState);

      var sig = dry + feedback * lpState;
      for (var k = 0; k < chain.length; k++) {
        sig = chain[k].processSample(sig);
      }

      tankBuffer[tankIdx] = Number.isFinite(sig) ? sig : 0;
      tankIdx = (tankIdx + 1) % tankDelaySamples;

      out[i] = dry * (1 - mix) + sig * mix;
    }
    return out;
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

  function playBuffer(samples, sampleRate) {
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

  function drawWaterfall(canvas, samples, sampleRate) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, w, h);

    var cols = 80;
    var rows = 40;
    var step = Math.max(1, Math.floor(samples.length / cols));
    var colW = w / cols;
    var rowH = h / rows;

    for (var c = 0; c < cols; c++) {
      var start = c * step;
      var energy = 0;
      for (var j = 0; j < step && start + j < samples.length; j++) {
        energy += Math.abs(samples[start + j]);
      }
      energy = Math.min(1, (energy / step) * 4.5);
      for (var r = 0; r < rows; r++) {
        var freqNorm = 1 - r / rows;
        var chirpBias = Math.max(0, 1 - Math.abs(freqNorm - Math.max(0.1, 1 - c / cols)) * 2.2);
        var val = Math.min(1, energy * (0.4 + 0.6 * chirpBias));
        var hue = 195 + val * 130;
        var light = 10 + val * 58;
        ctx.fillStyle = 'hsl(' + hue.toFixed(0) + ', 85%, ' + light.toFixed(0) + '%)';
        ctx.fillRect(c * colW, r * rowH, Math.ceil(colW), Math.ceil(rowH));
      }
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'src-modal is-open';
    modalEl.innerHTML =
      '<div class="src-dialog" role="dialog" aria-modal="true" aria-label="Dispersive Spring Reverb Lab">' +
      '  <div class="src-header">' +
      '    <h2>Helical Spring-Reverb &amp; Allpass Chirp Lab</h2>' +
      '    <button type="button" class="src-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="src-controls">' +
      '    <label>Dispersion (a): <input type="range" id="src-disp" min="-0.92" max="-0.1" step="0.02" value="-0.72"></label>' +
      '    <label>Tank Feedback: <input type="range" id="src-fb" min="0.1" max="0.9" step="0.02" value="0.68"></label>' +
      '    <label>Allpass Stages: <input type="range" id="src-stages" min="8" max="48" step="4" value="24"></label>' +
      '    <label>Wet Mix: <input type="range" id="src-mix" min="0" max="1" step="0.05" value="0.65"></label>' +
      '  </div>' +
      '  <div class="src-actions">' +
      '    <button type="button" id="src-pluck">Pluck Impulse</button>' +
      '    <button type="button" id="src-kick">Tank Kick-Crash</button>' +
      '  </div>' +
      '  <canvas id="src-canvas" width="640" height="240"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#src-canvas');
    var dispEl = modalEl.querySelector('#src-disp');
    var fbEl = modalEl.querySelector('#src-fb');
    var stagesEl = modalEl.querySelector('#src-stages');
    var mixEl = modalEl.querySelector('#src-mix');

    function trigger(isKick) {
      var sr = 44100;
      var len = Math.floor(sr * 1.4);
      var dry;
      if (isKick) {
        dry = new Float32Array(len);
        dry.set(generateSpringKick(8192, sr), 0);
      } else {
        dry = new Float32Array(len);
        dry[0] = 1.0;
      }
      var wet = renderSpringReverb(dry, sr, {
        dispersion: parseFloat(dispEl.value),
        feedback: parseFloat(fbEl.value),
        stages: parseInt(stagesEl.value, 10),
        mix: parseFloat(mixEl.value)
      });
      drawWaterfall(canvas, wet, sr);
      playBuffer(wet, sr);
    }

    modalEl.querySelector('.src-close').addEventListener('click', closeModal);
    modalEl.querySelector('#src-pluck').addEventListener('click', function () { trigger(false); });
    modalEl.querySelector('#src-kick').addEventListener('click', function () { trigger(true); });
    trigger(false);
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    clampCoeff: clampCoeff,
    createAllpassSection: createAllpassSection,
    computeAllpassGroupDelay: computeAllpassGroupDelay,
    generateSpringKick: generateSpringKick,
    renderSpringReverb: renderSpringReverb,
    openModal: openModal,
    closeModal: closeModal
  };
});

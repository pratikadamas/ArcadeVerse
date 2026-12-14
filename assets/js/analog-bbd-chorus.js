(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeAnalogBbdChorus = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MIN_CLOCK_HZ = 2000;
  var MAX_CLOCK_HZ = 200000;

  function clampClockHz(clockHz) {
    if (!Number.isFinite(clockHz)) return 40000;
    return Math.max(MIN_CLOCK_HZ, Math.min(MAX_CLOCK_HZ, clockHz));
  }

  function computeBbdBandwidth(clockHz) {
    var clk = clampClockHz(clockHz);
    var nyquist = clk * 0.45;
    return Math.max(500, Math.min(20000, nyquist));
  }

  function triangleLfo(phase) {
    var p = phase - Math.floor(phase);
    return 1 - 4 * Math.abs(p - 0.5);
  }

  function createBbdLine(stages) {
    var n = Math.max(64, Math.min(4096, Math.round(stages || 1024)));
    var buffer = new Float32Array(n);
    var writeIdx = 0;

    return {
      stages: n,
      write: function (sample) {
        buffer[writeIdx] = Number.isFinite(sample) ? sample : 0;
        writeIdx = (writeIdx + 1) % n;
      },
      readInterpolated: function (delaySamples) {
        var d = Math.max(0, Math.min(n - 2, Number.isFinite(delaySamples) ? delaySamples : 0));
        var idx0 = (writeIdx - 1 - Math.floor(d) + n * 2) % n;
        var idx1 = (idx0 - 1 + n) % n;
        var frac = d - Math.floor(d);
        return buffer[idx0] * (1 - frac) + buffer[idx1] * frac;
      },
      reset: function () {
        buffer.fill(0);
        writeIdx = 0;
      }
    };
  }

  function renderBbdChorus(input, sampleRate, opts) {
    var options = opts || {};
    var sr = sampleRate || 44100;
    var stages = options.stages || 1024;
    var clockHz = clampClockHz(options.clockHz !== undefined ? options.clockHz : 64000);
    var lfoRateHz = Math.max(0.05, Math.min(8, options.lfoRateHz !== undefined ? options.lfoRateHz : 0.65));
    var lfoDepthMs = Math.max(0, Math.min(12, options.lfoDepthMs !== undefined ? options.lfoDepthMs : 3.2));
    var crossMix = Math.max(0, Math.min(1, options.crossMix !== undefined ? options.crossMix : 0.35));
    var wetMix = Math.max(0, Math.min(1, options.wetMix !== undefined ? options.wetMix : 0.5));
    var invertWet = Boolean(options.invertWet);
    var clockBleed = Math.max(0, Math.min(0.05, options.clockBleed !== undefined ? options.clockBleed : 0.002));

    var cutoffHz = computeBbdBandwidth(clockHz);
    var rc = 1 / (2 * Math.PI * cutoffHz);
    var dt = 1 / sr;
    var lpAlpha = dt / (rc + dt);

    var lineL = createBbdLine(stages);
    var lineR = createBbdLine(stages);
    var baseDelaySamples = Math.min(stages - 4, Math.max(0, (options.baseDelayMs !== undefined ? options.baseDelayMs : (stages / (2 * clockHz)) * 1000) * 0.001 * sr));
    var depthSamples = lfoDepthMs * 0.001 * sr;

    var leftOut = new Float32Array(input.length);
    var rightOut = new Float32Array(input.length);
    var lpL = 0;
    var lpR = 0;
    var lfoPhase = 0;
    var lfoInc = lfoRateHz / sr;

    for (var i = 0; i < input.length; i++) {
      var dry = input[i];
      var modL = triangleLfo(lfoPhase);
      var modR = triangleLfo(lfoPhase + 0.25);

      var delayL = Math.max(0, Math.min(stages - 2, baseDelaySamples + modL * depthSamples));
      var delayR = Math.max(0, Math.min(stages - 2, baseDelaySamples + modR * depthSamples));

      lineL.write(dry);
      lineR.write(dry);

      var bleed = clockBleed * Math.sin(2 * Math.PI * (clockHz * 0.25) * (i / sr));
      var rawWetL = lineL.readInterpolated(delayL) + bleed;
      var rawWetR = lineR.readInterpolated(delayR) - bleed;

      lpL = lpL + lpAlpha * (rawWetL - lpL);
      lpR = lpR + lpAlpha * (rawWetR - lpR);

      var dimL = lpL * (1 - crossMix) + lpR * crossMix;
      var dimR = lpR * (1 - crossMix) + lpL * crossMix;

      var sign = invertWet ? -1 : 1;
      leftOut[i] = dry * (1 - wetMix) + sign * dimL * wetMix;
      rightOut[i] = dry * (1 - wetMix) + sign * dimR * wetMix;

      lfoPhase += lfoInc;
    }

    return {
      left: leftOut,
      right: rightOut,
      cutoffHz: cutoffHz,
      clockHz: clockHz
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

  function playStereo(left, right, sampleRate) {
    var ctx = ensureAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    var buf = ctx.createBuffer(2, left.length, sampleRate);
    buf.getChannelData(0).set(left);
    buf.getChannelData(1).set(right);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
  }

  function drawCombSpectrum(canvas, left, right) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (var g = 1; g < 4; g++) {
      var y = (h / 4) * g;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    var step = Math.max(1, Math.floor(left.length / w));
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var x = 0; x < w; x++) {
      var idx = Math.min(left.length - 1, x * step);
      var yL = h * 0.32 - left[idx] * (h * 0.22);
      if (x === 0) ctx.moveTo(x, yL);
      else ctx.lineTo(x, yL);
    }
    ctx.stroke();

    ctx.strokeStyle = '#a855f7';
    ctx.beginPath();
    for (var x2 = 0; x2 < w; x2++) {
      var idx2 = Math.min(right.length - 1, x2 * step);
      var yR = h * 0.72 - right[idx2] * (h * 0.22);
      if (x2 === 0) ctx.moveTo(x2, yR);
      else ctx.lineTo(x2, yR);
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
    modalEl.className = 'bbd-modal is-open';
    modalEl.innerHTML =
      '<div class="bbd-dialog" role="dialog" aria-modal="true" aria-label="Analog BBD MN3007 Chorus Lab">' +
      '  <div class="bbd-header">' +
      '    <h2>BBD MN3007 Clock-Rate Delay &amp; Dual-Phase Chorus</h2>' +
      '    <button type="button" class="bbd-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="bbd-controls">' +
      '    <label>Clock Rate (Hz): <input type="range" id="bbd-clock" min="8000" max="160000" step="2000" value="64000"></label>' +
      '    <label>LFO Rate (Hz): <input type="range" id="bbd-rate" min="0.1" max="5" step="0.1" value="0.65"></label>' +
      '    <label>LFO Depth (ms): <input type="range" id="bbd-depth" min="0" max="8" step="0.2" value="3.2"></label>' +
      '    <label>Dimension Cross-Mix: <input type="range" id="bbd-cross" min="0" max="1" step="0.05" value="0.35"></label>' +
      '  </div>' +
      '  <div class="bbd-actions">' +
      '    <button type="button" id="bbd-audition">Audition Sawtooth Chorus</button>' +
      '  </div>' +
      '  <canvas id="bbd-canvas" width="640" height="220"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#bbd-canvas');
    var clockEl = modalEl.querySelector('#bbd-clock');
    var rateEl = modalEl.querySelector('#bbd-rate');
    var depthEl = modalEl.querySelector('#bbd-depth');
    var crossEl = modalEl.querySelector('#bbd-cross');

    function trigger() {
      var sr = 44100;
      var len = Math.floor(sr * 1.2);
      var dry = new Float32Array(len);
      for (var i = 0; i < len; i++) {
        var t = i / sr;
        var env = Math.min(1, t * 20) * Math.exp(-t * 2.2);
        dry[i] = (2 * ((t * 220) % 1) - 1) * 0.35 * env;
      }
      var res = renderBbdChorus(dry, sr, {
        clockHz: parseFloat(clockEl.value),
        lfoRateHz: parseFloat(rateEl.value),
        lfoDepthMs: parseFloat(depthEl.value),
        crossMix: parseFloat(crossEl.value)
      });
      drawCombSpectrum(canvas, res.left, res.right);
      playStereo(res.left, res.right, sr);
    }

    modalEl.querySelector('.bbd-close').addEventListener('click', closeModal);
    modalEl.querySelector('#bbd-audition').addEventListener('click', trigger);
    trigger();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    clampClockHz: clampClockHz,
    computeBbdBandwidth: computeBbdBandwidth,
    triangleLfo: triangleLfo,
    createBbdLine: createBbdLine,
    renderBbdChorus: renderBbdChorus,
    openModal: openModal,
    closeModal: closeModal
  };
});

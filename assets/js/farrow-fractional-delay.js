(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeFarrowFractionalDelay = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function farrowLagrangeCoeffs(mu) {
    var m = Number.isFinite(mu) ? Math.max(0, Math.min(0.999999, mu)) : 0;
    var d = 1 + m;
    var h0 = -((d - 1) * (d - 2) * (d - 3)) / 6;
    var h1 = (d * (d - 2) * (d - 3)) / 2;
    var h2 = -(d * (d - 1) * (d - 3)) / 2;
    var h3 = (d * (d - 1) * (d - 2)) / 6;
    return [h0, h1, h2, h3];
  }

  function createFarrowDelayLine(maxDelay) {
    var cap = Math.max(16, Math.round(maxDelay || 2048));
    var buf = new Float32Array(cap);
    var writeIdx = 0;

    return {
      capacity: cap,
      write: function (x) {
        buf[writeIdx] = Number.isFinite(x) ? x : 0;
        writeIdx = (writeIdx + 1) % cap;
      },
      read: function (delaySamples) {
        var tau = Math.max(1, Math.min(cap - 5, Number.isFinite(delaySamples) ? delaySamples : 1));
        var nInt = Math.floor(tau - 1);
        var mu = (tau - 1) - nInt;
        var h = farrowLagrangeCoeffs(mu);

        var idx0 = (writeIdx - 1 - nInt + cap * 2) % cap;
        var idx1 = (idx0 - 1 + cap) % cap;
        var idx2 = (idx0 - 2 + cap) % cap;
        var idx3 = (idx0 - 3 + cap) % cap;

        return h[0] * buf[idx0] + h[1] * buf[idx1] + h[2] * buf[idx2] + h[3] * buf[idx3];
      },
      reset: function () {
        buf.fill(0);
        writeIdx = 0;
      }
    };
  }

  function renderFarrowSweep(input, sampleRate, opts) {
    var options = opts || {};
    var sr = sampleRate || 44100;
    var baseMs = options.baseMs !== undefined ? options.baseMs : 4.0;
    var depthMs = options.depthMs !== undefined ? options.depthMs : 2.0;
    var rateHz = options.rateHz !== undefined ? options.rateHz : 1.2;
    var feedback = Math.max(0, Math.min(0.85, options.feedback !== undefined ? options.feedback : 0.45));
    var mix = Math.max(0, Math.min(1, options.mix !== undefined ? options.mix : 0.5));

    var line = createFarrowDelayLine(Math.ceil(sr * 0.1));
    var out = new Float32Array(input.length);
    var baseSamp = baseMs * 0.001 * sr;
    var depthSamp = depthMs * 0.001 * sr;

    for (var i = 0; i < input.length; i++) {
      var dry = input[i];
      var lfo = 0.5 * (1 + Math.sin(2 * Math.PI * rateHz * (i / sr)));
      var tau = Math.max(1.5, baseSamp + lfo * depthSamp);
      var wet = line.read(tau);
      line.write(dry + feedback * wet);
      out[i] = dry * (1 - mix) + wet * mix;
    }
    return out;
  }

  var modalEl = null;
  var audioCtx = null;

  function playBuffer(samples, sampleRate) {
    if (typeof window === 'undefined') return;
    if (!audioCtx) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    var buf = audioCtx.createBuffer(1, samples.length, sampleRate);
    buf.getChannelData(0).set(samples);
    var src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(audioCtx.destination);
    src.start();
  }

  function drawInterpolation(canvas, mu) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    var hCoeffs = farrowLagrangeCoeffs(mu);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x = 0; x < w; x++) {
      var omega = (x / w) * Math.PI;
      var re = 0, im = 0;
      for (var k = 0; k < 4; k++) {
        re += hCoeffs[k] * Math.cos(omega * k);
        im -= hCoeffs[k] * Math.sin(omega * k);
      }
      var mag = Math.hypot(re, im);
      var py = h - 20 - Math.min(1.2, mag) * (h - 50);
      if (x === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('Farrow Cubic Magnitude Response (mu = ' + mu.toFixed(2) + ')', 14, 22);
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'ffd-modal is-open';
    modalEl.innerHTML =
      '<div class="ffd-dialog" role="dialog" aria-modal="true" aria-label="Farrow Fractional Delay Lab">' +
      '  <div class="ffd-header">' +
      '    <h2>Cubic Farrow-Structure Fractional Delay Lab</h2>' +
      '    <button type="button" class="ffd-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="ffd-controls">' +
      '    <label>Fractional Offset (mu): <input type="range" id="ffd-mu" min="0" max="0.99" step="0.01" value="0.35"></label>' +
      '    <button type="button" id="ffd-play">Audition Comb Sweep</button>' +
      '  </div>' +
      '  <canvas id="ffd-canvas" width="560" height="220"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#ffd-canvas');
    var muEl = modalEl.querySelector('#ffd-mu');

    function update() {
      drawInterpolation(canvas, parseFloat(muEl.value));
    }

    muEl.addEventListener('input', update);
    modalEl.querySelector('#ffd-play').addEventListener('click', function () {
      var sr = 44100;
      var dry = new Float32Array(sr);
      for (var i = 0; i < dry.length; i++) {
        dry[i] = (2 * (((i / sr) * 180) % 1) - 1) * 0.3 * Math.exp(-(i / sr) * 1.5);
      }
      playBuffer(renderFarrowSweep(dry, sr, {}), sr);
    });
    modalEl.querySelector('.ffd-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    farrowLagrangeCoeffs: farrowLagrangeCoeffs,
    createFarrowDelayLine: createFarrowDelayLine,
    renderFarrowSweep: renderFarrowSweep,
    openModal: openModal,
    closeModal: closeModal
  };
});

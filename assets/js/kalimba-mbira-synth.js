(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKalimbaMbiraSynth = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CANTILEVER_MODAL_RATIOS = [1, 6.267, 17.55, 34.39];

  function computeModalFrequencies(fundamentalHz) {
    var f0 = Math.max(40, Math.min(2000, Number.isFinite(fundamentalHz) ? fundamentalHz : 261.63));
    return CANTILEVER_MODAL_RATIOS.map(function (r) {
      return f0 * r;
    });
  }

  function clampModeQ(q) {
    if (!Number.isFinite(q)) return 40;
    return Math.max(1, Math.min(250, q));
  }

  function renderKalimbaTine(fundamentalHz, length, sampleRate, opts) {
    var options = opts || {};
    var sr = sampleRate || 44100;
    var n = Math.max(128, Math.round(length || sr * 1.4));
    var freqs = computeModalFrequencies(fundamentalHz);
    var baseQ = clampModeQ(options.q !== undefined ? options.q : 55);
    var gourdFreq = Math.max(80, Math.min(800, options.gourdFreq || 195));
    var gourdCoupling = Math.max(0, Math.min(1, options.gourdCoupling !== undefined ? options.gourdCoupling : 0.45));
    var sizzle = Math.max(0, Math.min(1, options.sizzle !== undefined ? options.sizzle : 0.2));

    var modeAmps = [1.0, 0.34, 0.14, 0.05];
    var modeDecays = [
      baseQ * 0.045,
      baseQ * 0.012,
      baseQ * 0.005,
      baseQ * 0.0025
    ];

    var out = new Float32Array(n);
    var attackSamples = Math.max(8, Math.round(sr * 0.003));

    // Simple 2-pole Helmholtz gourd bandpass state
    var omegaG = (2 * Math.PI * gourdFreq) / sr;
    var rG = 0.96;
    var a1G = -2 * rG * Math.cos(omegaG);
    var a2G = rG * rG;
    var gY1 = 0;
    var gY2 = 0;

    for (var i = 0; i < n; i++) {
      var t = i / sr;
      var envClickFree = i < attackSamples ? i / attackSamples : 1.0;
      var sum = 0;

      for (var m = 0; m < freqs.length; m++) {
        var f = freqs[m];
        if (f < sr * 0.45) {
          var decay = Math.exp(-t / Math.max(0.01, modeDecays[m]));
          sum += modeAmps[m] * decay * Math.sin(2 * Math.PI * f * t);
        }
      }

      if (sizzle > 0) {
        var buzz = Math.sin(2 * Math.PI * 1850 * t) * Math.exp(-t * 14) * (sum > 0 ? 1 : -0.5);
        sum += sizzle * 0.18 * buzz;
      }

      var gOut = (1 - rG) * sum - a1G * gY1 - a2G * gY2;
      gY2 = gY1;
      gY1 = gOut;

      var mixed = sum * (1 - gourdCoupling * 0.4) + gOut * gourdCoupling;
      out[i] = Math.tanh(mixed * 0.35) * envClickFree;
    }

    return out;
  }

  var TINE_NOTES = [
    { label: 'C4', freq: 261.63 },
    { label: 'D4', freq: 293.66 },
    { label: 'E4', freq: 329.63 },
    { label: 'G4', freq: 392.00 },
    { label: 'A4', freq: 440.00 },
    { label: 'C5', freq: 523.25 },
    { label: 'D5', freq: 587.33 },
    { label: 'E5', freq: 659.25 },
    { label: 'G5', freq: 783.99 }
  ];

  var modalEl = null;
  var audioCtx = null;

  function ensureAudioContext() {
    if (!audioCtx && typeof window !== 'undefined') {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    return audioCtx;
  }

  function playTine(samples, sampleRate) {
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

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'kms-modal is-open';
    modalEl.innerHTML =
      '<div class="kms-dialog" role="dialog" aria-modal="true" aria-label="Kalimba Mbira Modal Synth">' +
      '  <div class="kms-header">' +
      '    <h2>Lamellophone Kalimba / Mbira Modal Synth</h2>' +
      '    <button type="button" class="kms-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="kms-controls">' +
      '    <label>Mode Q Damping: <input type="range" id="kms-q" min="15" max="140" step="5" value="55"></label>' +
      '    <label>Gourd Coupling: <input type="range" id="kms-gourd" min="0" max="1" step="0.05" value="0.45"></label>' +
      '    <label>Sizzle Buzz: <input type="range" id="kms-sizzle" min="0" max="0.8" step="0.05" value="0.2"></label>' +
      '  </div>' +
      '  <div class="kms-tines" id="kms-tines"></div>' +
      '</div>';

    document.body.appendChild(modalEl);

    var tinesEl = modalEl.querySelector('#kms-tines');
    var qEl = modalEl.querySelector('#kms-q');
    var gourdEl = modalEl.querySelector('#kms-gourd');
    var sizzleEl = modalEl.querySelector('#kms-sizzle');

    TINE_NOTES.forEach(function (note, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kms-tine';
      btn.textContent = note.label;
      btn.style.height = (130 - Math.abs(idx - 4) * 12) + 'px';
      btn.addEventListener('click', function () {
        btn.classList.remove('is-plucked');
        void btn.offsetWidth;
        btn.classList.add('is-plucked');
        var sr = 44100;
        var samples = renderKalimbaTine(note.freq, Math.floor(sr * 1.4), sr, {
          q: parseFloat(qEl.value),
          gourdCoupling: parseFloat(gourdEl.value),
          sizzle: parseFloat(sizzleEl.value)
        });
        playTine(samples, sr);
      });
      tinesEl.appendChild(btn);
    });

    modalEl.querySelector('.kms-close').addEventListener('click', closeModal);
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    CANTILEVER_MODAL_RATIOS: CANTILEVER_MODAL_RATIOS,
    computeModalFrequencies: computeModalFrequencies,
    clampModeQ: clampModeQ,
    renderKalimbaTine: renderKalimbaTine,
    openModal: openModal,
    closeModal: closeModal
  };
});

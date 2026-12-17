(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMfccMelCepstrum = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function hzToMel(hz) {
    return 2595 * Math.log10(1 + Math.max(0, hz) / 700);
  }

  function melToHz(mel) {
    return 700 * (Math.pow(10, mel / 2595) - 1);
  }

  function preEmphasis(samples, alpha) {
    var a = alpha !== undefined ? alpha : 0.97;
    var out = new Float32Array(samples.length);
    if (samples.length === 0) return out;
    out[0] = samples[0];
    for (var i = 1; i < samples.length; i++) {
      out[i] = samples[i] - a * samples[i - 1];
    }
    return out;
  }

  function buildMelFilterbank(numFilters, fftSize, sampleRate, minHz, maxHz) {
    var nFilters = numFilters || 26;
    var nFft = fftSize || 512;
    var sr = sampleRate || 44100;
    var fMin = minHz !== undefined ? minHz : 80;
    var fMax = maxHz !== undefined ? maxHz : sr * 0.5;
    var nBins = Math.floor(nFft / 2) + 1;

    var melMin = hzToMel(fMin);
    var melMax = hzToMel(fMax);
    var melPts = new Float64Array(nFilters + 2);
    var binPts = new Int32Array(nFilters + 2);

    for (var i = 0; i < nFilters + 2; i++) {
      melPts[i] = melMin + (i / (nFilters + 1)) * (melMax - melMin);
      var hz = melToHz(melPts[i]);
      binPts[i] = Math.min(nBins - 1, Math.max(0, Math.floor(((nFft + 1) * hz) / sr)));
    }

    var filters = [];
    for (var m = 1; m <= nFilters; m++) {
      var f = new Float32Array(nBins);
      var left = binPts[m - 1];
      var center = binPts[m];
      var right = binPts[m + 1];

      for (var k = left; k < center; k++) {
        if (center > left) f[k] = (k - left) / (center - left);
      }
      f[center] = 1.0;
      for (var k2 = center + 1; k2 <= right; k2++) {
        if (right > center) f[k2] = (right - k2) / (right - center);
      }
      filters.push(f);
    }
    return filters;
  }

  function dctII(vec, numCoeffs) {
    var N = vec.length;
    var K = numCoeffs !== undefined ? numCoeffs : N;
    var out = new Float64Array(K);
    var norm0 = Math.sqrt(1 / N);
    var normK = Math.sqrt(2 / N);

    for (var k = 0; k < K; k++) {
      var sum = 0;
      for (var n = 0; n < N; n++) {
        sum += vec[n] * Math.cos((Math.PI * k * (n + 0.5)) / N);
      }
      out[k] = (k === 0 ? norm0 : normK) * sum;
    }
    return out;
  }

  function computePowerSpectrum(frame) {
    var N = frame.length;
    var nBins = Math.floor(N / 2) + 1;
    var power = new Float64Array(nBins);
    for (var k = 0; k < nBins; k++) {
      var re = 0;
      var im = 0;
      for (var n = 0; n < N; n++) {
        var win = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (N - 1)));
        var ang = (2 * Math.PI * k * n) / N;
        re += frame[n] * win * Math.cos(ang);
        im -= frame[n] * win * Math.sin(ang);
      }
      power[k] = (re * re + im * im) / N;
    }
    return power;
  }

  function computeMfcc(samples, sampleRate, opts) {
    var options = opts || {};
    var fftSize = options.fftSize || 256;
    var numFilters = options.numFilters || 26;
    var numCoeffs = options.numCoeffs || 13;
    var lifterL = options.lifterL || 22;

    var emph = preEmphasis(samples, 0.97);
    var frame = emph.subarray(0, Math.min(fftSize, emph.length));
    if (frame.length < fftSize) {
      var padded = new Float32Array(fftSize);
      padded.set(frame);
      frame = padded;
    }

    var power = computePowerSpectrum(frame);
    var filters = buildMelFilterbank(numFilters, fftSize, sampleRate || 44100);
    var logEnergies = new Float64Array(numFilters);

    for (var m = 0; m < numFilters; m++) {
      var e = 0;
      var filt = filters[m];
      for (var k = 0; k < power.length; k++) {
        e += power[k] * filt[k];
      }
      logEnergies[m] = Math.log(Math.max(1e-10, e));
    }

    var mfcc = dctII(logEnergies, numCoeffs);
    for (var c = 1; c < mfcc.length; c++) {
      mfcc[c] *= 1 + (lifterL * 0.5) * Math.sin((Math.PI * c) / lifterL);
    }

    return {
      mfcc: mfcc,
      filters: filters,
      logEnergies: logEnergies
    };
  }

  var modalEl = null;
  var audioCtx = null;

  function playTone(samples, sampleRate) {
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

  function drawAnalyzer(canvas, res) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    // Top half: 26 triangular Mel filters
    var topH = h * 0.45;
    res.filters.forEach(function (filt, idx) {
      ctx.strokeStyle = 'hsl(' + ((idx * 12) % 360) + ', 80%, 60%)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var k = 0; k < filt.length; k++) {
        var x = (k / (filt.length - 1)) * w;
        var y = topH - filt[k] * (topH - 16);
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    // Bottom half: MFCC c0..c12 bars
    var barW = w / res.mfcc.length;
    var baseY = h * 0.78;
    for (var c = 0; c < res.mfcc.length; c++) {
      var val = Math.max(-25, Math.min(25, res.mfcc[c]));
      var bh = (val / 25) * (h * 0.18);
      ctx.fillStyle = bh >= 0 ? '#38bdf8' : '#f59e0b';
      ctx.fillRect(c * barW + 4, bh >= 0 ? baseY - bh : baseY, barW - 8, Math.abs(bh));
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'mfc-modal is-open';
    modalEl.innerHTML =
      '<div class="mfc-dialog" role="dialog" aria-modal="true" aria-label="MFCC Mel Filterbank Analyzer">' +
      '  <div class="mfc-header">' +
      '    <h2>MFCC Triangular Filterbank &amp; Cepstrum Analyzer</h2>' +
      '    <button type="button" class="mfc-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="mfc-controls">' +
      '    <label>Test Tone (Hz): <input type="range" id="mfc-freq" min="150" max="1200" step="25" value="440"></label>' +
      '    <button type="button" id="mfc-play">Audition &amp; Analyze</button>' +
      '  </div>' +
      '  <canvas id="mfc-canvas" width="560" height="260"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#mfc-canvas');
    var freqEl = modalEl.querySelector('#mfc-freq');

    function trigger(playAudio) {
      var sr = 44100;
      var f = parseFloat(freqEl.value);
      var samples = new Float32Array(Math.floor(sr * 0.4));
      for (var i = 0; i < samples.length; i++) {
        samples[i] = 0.4 * Math.sin(2 * Math.PI * f * (i / sr)) + 0.15 * Math.sin(2 * Math.PI * f * 3 * (i / sr));
      }
      var res = computeMfcc(samples, sr, {});
      drawAnalyzer(canvas, res);
      if (playAudio) playTone(samples, sr);
    }

    freqEl.addEventListener('input', function () { trigger(false); });
    modalEl.querySelector('#mfc-play').addEventListener('click', function () { trigger(true); });
    modalEl.querySelector('.mfc-close').addEventListener('click', closeModal);
    trigger(false);
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    hzToMel: hzToMel,
    melToHz: melToHz,
    preEmphasis: preEmphasis,
    buildMelFilterbank: buildMelFilterbank,
    dctII: dctII,
    computeMfcc: computeMfcc,
    openModal: openModal,
    closeModal: closeModal
  };
});

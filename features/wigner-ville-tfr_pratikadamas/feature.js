(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeWignerVilleTfr = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function nextPow2(n) {
    var p = 1;
    while (p < n) p <<= 1;
    return p;
  }

  function fft(re, im, invert) {
    var n = re.length;
    for (var i = 1, j = 0; i < n; i++) {
      var bit = n >> 1;
      for (; j & bit; bit >>= 1) {
        j ^= bit;
      }
      j ^= bit;
      if (i < j) {
        var tr = re[i]; re[i] = re[j]; re[j] = tr;
        var ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }

    for (var len = 2; len <= n; len <<= 1) {
      var ang = (2 * Math.PI / len) * (invert ? 1 : -1);
      var wlenRe = Math.cos(ang);
      var wlenIm = Math.sin(ang);
      for (var k = 0; k < n; k += len) {
        var wRe = 1;
        var wIm = 0;
        for (var m = 0; m < len / 2; m++) {
          var uRe = re[k + m];
          var uIm = im[k + m];
          var vRe = re[k + m + len / 2] * wRe - im[k + m + len / 2] * wIm;
          var vIm = re[k + m + len / 2] * wIm + im[k + m + len / 2] * wRe;
          re[k + m] = uRe + vRe;
          im[k + m] = uIm + vIm;
          re[k + m + len / 2] = uRe - vRe;
          im[k + m + len / 2] = uIm - vIm;
          var nextWRe = wRe * wlenRe - wIm * wlenIm;
          wIm = wRe * wlenIm + wIm * wlenRe;
          wRe = nextWRe;
        }
      }
    }

    if (invert) {
      for (var s = 0; s < n; s++) {
        re[s] /= n;
        im[s] /= n;
      }
    }
  }

  /**
   * Computes the analytic signal z[n] = x[n] + j*H{x[n]} via Hilbert frequency-domain masking.
   */
  function analyticSignal(samples) {
    if (!samples || typeof samples.length !== 'number' || samples.length < 4) {
      throw new Error('Samples must be an array/TypedArray of length >= 4.');
    }
    var origLen = samples.length;
    var N = nextPow2(origLen);
    var re = new Float64Array(N);
    var im = new Float64Array(N);
    for (var i = 0; i < origLen; i++) {
      re[i] = samples[i];
    }

    fft(re, im, false);

    // Double positive frequencies, zero negative frequencies
    var half = N >> 1;
    for (var k = 1; k < half; k++) {
      re[k] *= 2;
      im[k] *= 2;
    }
    for (var k2 = half + 1; k2 < N; k2++) {
      re[k2] = 0;
      im[k2] = 0;
    }

    fft(re, im, true);

    return {
      re: re.slice(0, origLen),
      im: im.slice(0, origLen)
    };
  }

  function generateLinearChirp(numSamples, sampleRate, f0, f1) {
    if (!Number.isFinite(numSamples) || numSamples < 8 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
      throw new Error('Invalid chirp numSamples or sampleRate.');
    }
    var out = new Float64Array(numSamples);
    var dur = numSamples / sampleRate;
    var k = (f1 - f0) / dur;
    for (var n = 0; n < numSamples; n++) {
      var t = n / sampleRate;
      var phase = 2 * Math.PI * (f0 * t + 0.5 * k * t * t);
      out[n] = Math.cos(phase);
    }
    return out;
  }

  /**
   * Computes Wigner-Ville or Pseudo-Wigner-Ville (Hann-windowed lag) Distribution.
   */
  function computePWVD(samples, options) {
    var analytic = analyticSignal(samples);
    var N = analytic.re.length;
    var opts = options || {};
    var fftSize = nextPow2(opts.fftSize || 128);
    var halfLag = Math.min(opts.halfLag || 24, (fftSize >> 1) - 1);
    var timeStep = Math.max(1, opts.timeStep || 2);
    var useHann = opts.useHann !== false;

    var frames = [];
    var times = [];
    var re = new Float64Array(fftSize);
    var im = new Float64Array(fftSize);

    for (var n = 0; n < N; n += timeStep) {
      re.fill(0);
      im.fill(0);

      for (var tau = -halfLag; tau <= halfLag; tau++) {
        var idxPlus = n + tau;
        var idxMinus = n - tau;
        if (idxPlus < 0 || idxPlus >= N || idxMinus < 0 || idxMinus >= N) continue;

        var win = useHann
          ? 0.5 * (1 + Math.cos((Math.PI * tau) / (halfLag + 1)))
          : 1;

        var zr1 = analytic.re[idxPlus];
        var zi1 = analytic.im[idxPlus];
        var zr2 = analytic.re[idxMinus];
        var zi2 = -analytic.im[idxMinus]; // conjugate

        var prodRe = zr1 * zr2 - zi1 * zi2;
        var prodIm = zr1 * zi2 + zi1 * zr2;

        var bin = (tau + fftSize) % fftSize;
        re[bin] = win * prodRe;
        im[bin] = win * prodIm;
      }

      fft(re, im, false);

      // Analytic signal maps frequencies into [0, fftSize/2)
      var numBins = fftSize >> 1;
      var row = new Float64Array(numBins);
      for (var k = 0; k < numBins; k++) {
        row[k] = re[k];
      }
      frames.push(row);
      times.push(n);
    }

    return {
      frames: frames,
      times: times,
      numBins: fftSize >> 1
    };
  }

  function peakFrequencyAtFrame(row, sampleRate) {
    var maxVal = -Infinity;
    var maxIdx = 0;
    for (var k = 0; k < row.length; k++) {
      if (row[k] > maxVal) {
        maxVal = row[k];
        maxIdx = k;
      }
    }
    // WVD frequency axis is scaled by 0.5 relative to standard DFT
    return (maxIdx * sampleRate) / (4 * row.length);
  }

  function mount(container) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var useHann = true;
    var dualChirp = false;

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'wvt-root';
    rootEl.innerHTML =
      '<div class="wvt-header">' +
      '  <div class="wvt-title">Pseudo-Wigner-Ville Chirp Analyzer</div>' +
      '  <div class="wvt-controls">' +
      '    <label class="wvt-check"><input type="checkbox" data-role="hann" checked> Hann Lag Window</label>' +
      '    <label class="wvt-check"><input type="checkbox" data-role="dual"> Dual Chirp</label>' +
      '  </div>' +
      '</div>' +
      '<canvas class="wvt-canvas" width="440" height="200"></canvas>' +
      '<div class="wvt-info"></div>';

    container.appendChild(rootEl);

    var canvas = rootEl.querySelector('.wvt-canvas');
    var ctx = canvas.getContext('2d');
    var hannBox = rootEl.querySelector('[data-role="hann"]');
    var dualBox = rootEl.querySelector('[data-role="dual"]');
    var infoEl = rootEl.querySelector('.wvt-info');

    function render() {
      var sr = 1000;
      var N = 256;
      var sig = generateLinearChirp(N, sr, 60, 380);
      if (dualChirp) {
        var sig2 = generateLinearChirp(N, sr, 380, 60);
        for (var i = 0; i < N; i++) sig[i] = 0.5 * (sig[i] + sig2[i]);
      }

      var tfr = computePWVD(sig, { fftSize: 128, halfLag: 24, timeStep: 2, useHann: useHann });
      var cols = tfr.frames.length;
      var rows = tfr.numBins;

      var maxVal = 1e-6;
      for (var c = 0; c < cols; c++) {
        for (var r = 0; r < rows; r++) {
          if (tfr.frames[c][r] > maxVal) maxVal = tfr.frames[c][r];
        }
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var cw = canvas.width / cols;
      var ch = canvas.height / rows;

      for (var c2 = 0; c2 < cols; c2++) {
        for (var r2 = 0; r2 < rows; r2++) {
          var v = Math.max(0, tfr.frames[c2][r2]) / maxVal;
          var alpha = Math.pow(v, 0.7);
          ctx.fillStyle = 'rgba(56, 189, 248, ' + alpha.toFixed(3) + ')';
          ctx.fillRect(c2 * cw, canvas.height - (r2 + 1) * ch, Math.ceil(cw), Math.ceil(ch));
        }
      }

      infoEl.textContent = (useHann ? 'Pseudo-WVD (Hann)' : 'Raw WVD') +
        ' | Frames: ' + cols + ' | Bins: ' + rows;
    }

    hannBox.addEventListener('change', function () {
      useHann = hannBox.checked;
      render();
    });
    dualBox.addEventListener('change', function () {
      dualChirp = dualBox.checked;
      render();
    });

    render();

    return {
      render: render,
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    analyticSignal: analyticSignal,
    generateLinearChirp: generateLinearChirp,
    computePWVD: computePWVD,
    peakFrequencyAtFrame: peakFrequencyAtFrame,
    mount: mount
  };
}));

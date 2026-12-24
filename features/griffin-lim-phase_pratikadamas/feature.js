(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGriffinLimPhase = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function hannWindow(N) {
    var win = new Float64Array(N);
    for (var i = 0; i < N; i++) {
      win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / N));
    }
    return win;
  }

  function dftFrame(frame) {
    var N = frame.length;
    var re = new Float64Array(N);
    var im = new Float64Array(N);
    var mag = new Float64Array(N);
    for (var k = 0; k < N; k++) {
      var r = 0, imVal = 0;
      for (var n = 0; n < N; n++) {
        var ang = (2 * Math.PI * k * n) / N;
        r += frame[n] * Math.cos(ang);
        imVal -= frame[n] * Math.sin(ang);
      }
      re[k] = r;
      im[k] = imVal;
      mag[k] = Math.hypot(r, imVal);
    }
    return { re: re, im: im, mag: mag };
  }

  function idftFrame(re, im) {
    var N = re.length;
    var out = new Float64Array(N);
    for (var n = 0; n < N; n++) {
      var sum = 0;
      for (var k = 0; k < N; k++) {
        var ang = (2 * Math.PI * k * n) / N;
        sum += re[k] * Math.cos(ang) - im[k] * Math.sin(ang);
      }
      out[n] = sum / N;
    }
    return out;
  }

  function stft(signal, fftSize, hopSize) {
    var N = fftSize || 32;
    var hop = hopSize || Math.floor(N / 2);
    var win = hannWindow(N);
    var frames = [];
    for (var start = 0; start + N <= signal.length; start += hop) {
      var buf = new Float64Array(N);
      for (var i = 0; i < N; i++) buf[i] = signal[start + i] * win[i];
      frames.push(dftFrame(buf));
    }
    return frames;
  }

  function istft(frames, fftSize, hopSize, targetLen) {
    var N = fftSize || 32;
    var hop = hopSize || Math.floor(N / 2);
    var win = hannWindow(N);
    var len = targetLen || (frames.length - 1) * hop + N;
    var out = new Float64Array(len);
    var norm = new Float64Array(len);

    for (var f = 0; f < frames.length; f++) {
      var start = f * hop;
      var timeFrame = idftFrame(frames[f].re, frames[f].im);
      for (var i = 0; i < N && start + i < len; i++) {
        out[start + i] += timeFrame[i] * win[i];
        norm[start + i] += win[i] * win[i];
      }
    }

    for (var j = 0; j < len; j++) {
      if (norm[j] > 1e-8) out[j] /= norm[j];
    }
    return out;
  }

  function griffinLim(targetMags, fftSize, hopSize, iterations, targetLen) {
    if (!Array.isArray(targetMags) || targetMags.length === 0) {
      return { signal: new Float64Array(0), errors: [] };
    }
    var N = fftSize || 32;
    var hop = hopSize || Math.floor(N / 2);
    var iters = Math.max(1, iterations || 10);
    var len = targetLen || (targetMags.length - 1) * hop + N;

    // Initialize with zero phase
    var frames = targetMags.map(function (mag) {
      return { re: new Float64Array(mag), im: new Float64Array(N) };
    });

    var errors = [];
    var signal = istft(frames, N, hop, len);

    for (var it = 0; it < iters; it++) {
      var recon = stft(signal, N, hop);
      var sqErr = 0;
      var count = 0;
      for (var f = 0; f < Math.min(recon.length, targetMags.length); f++) {
        for (var k = 0; k < N; k++) {
          var tMag = targetMags[f][k];
          var rMag = recon[f].mag[k];
          var diff = rMag - tMag;
          sqErr += diff * diff;
          count++;
          var scale = rMag > 1e-12 ? tMag / rMag : 0;
          frames[f].re[k] = recon[f].re[k] * scale;
          frames[f].im[k] = recon[f].im[k] * scale;
        }
      }
      errors.push(Math.sqrt(sqErr / Math.max(1, count)));
      signal = istft(frames, N, hop, len);
    }

    return { signal: signal, errors: errors };
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    var sr = 800;
    var sig = new Float64Array(128);
    for (var i = 0; i < sig.length; i++) sig[i] = Math.sin(2 * Math.PI * 100 * (i / sr));
    var mags = stft(sig, 32, 16).map(function (f) { return f.mag; });
    var res = griffinLim(mags, 32, 16, 8, sig.length);

    container.innerHTML =
      '<div class="glp-panel" role="region" aria-label="Griffin-Lim Phase Reconstruction">' +
      '  <h3>Griffin-Lim Iterative Phase Reconstruction</h3>' +
      '  <div class="glp-stats">Initial Error: <strong>' + res.errors[0].toFixed(4) + '</strong> | Final Error: <strong>' + res.errors[res.errors.length - 1].toFixed(4) + '</strong></div>' +
      '</div>';
    return res;
  }

  return {
    hannWindow: hannWindow,
    stft: stft,
    istft: istft,
    griffinLim: griffinLim,
    mount: mount
  };
});

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMdctPsychoacousticLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function sineWindow(N) {
    var w = new Float64Array(N);
    for (var n = 0; n < N; n += 1) {
      w[n] = Math.sin((Math.PI / N) * (n + 0.5));
    }
    return w;
  }

  function mdct(block) {
    var N = block.length;
    var M = N / 2;
    var win = sineWindow(N);
    var X = new Float64Array(M);
    for (var k = 0; k < M; k += 1) {
      var sum = 0;
      for (var n = 0; n < N; n += 1) {
        sum += block[n] * win[n] * Math.cos((Math.PI / M) * (n + 0.5 + M * 0.5) * (k + 0.5));
      }
      X[k] = sum;
    }
    return X;
  }

  function imdct(coeffs) {
    var M = coeffs.length;
    var N = M * 2;
    var win = sineWindow(N);
    var x = new Float64Array(N);
    for (var n = 0; n < N; n += 1) {
      var sum = 0;
      for (var k = 0; k < M; k += 1) {
        sum += coeffs[k] * Math.cos((Math.PI / M) * (n + 0.5 + M * 0.5) * (k + 0.5));
      }
      x[n] = (2 / M) * sum * win[n];
    }
    return x;
  }

  function hzToBark(f) {
    return 13 * Math.atan(0.00076 * f) + 3.5 * Math.atan(Math.pow(f / 7500, 2));
  }

  function mountMdctLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-mdct-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-mdct-canvas';
    canvas.width = 640;
    canvas.height = 280;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    sineWindow: sineWindow,
    mdct: mdct,
    imdct: imdct,
    hzToBark: hzToBark,
    mountMdctLab: mountMdctLab
  };
}));

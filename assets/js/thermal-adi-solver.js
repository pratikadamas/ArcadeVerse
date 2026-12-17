(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeThermalAdiSolver = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function solveThomas(a, b, c, d) {
    var n = d.length;
    var cp = new Float64Array(n);
    var dp = new Float64Array(n);
    cp[0] = c[0] / b[0];
    dp[0] = d[0] / b[0];
    for (var i = 1; i < n; i += 1) {
      var m = b[i] - a[i] * cp[i - 1];
      cp[i] = c[i] / m;
      dp[i] = (d[i] - a[i] * dp[i - 1]) / m;
    }
    var x = new Float64Array(n);
    x[n - 1] = dp[n - 1];
    for (var j = n - 2; j >= 0; j -= 1) {
      x[j] = dp[j] - cp[j] * x[j + 1];
    }
    return x;
  }

  function stepAdi1D(u, r) {
    var n = u.length;
    var a = new Float64Array(n).fill(-r);
    var b = new Float64Array(n).fill(1 + 2 * r);
    var c = new Float64Array(n).fill(-r);
    a[0] = 0; c[n - 1] = 0;
    b[0] = 1 + r; b[n - 1] = 1 + r;
    return solveThomas(a, b, c, u);
  }

  function mountAdiLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-tas-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-tas-canvas';
    canvas.width = 640;
    canvas.height = 320;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    solveThomas: solveThomas,
    stepAdi1D: stepAdi1D,
    mountAdiLab: mountAdiLab
  };
}));

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTriodeSagShaper = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function korenPlateCurrent(vg, vp, kp, kvb, mu) {
    var kpVal = kp || 600;
    var kvbVal = kvb || 300;
    var muVal = mu || 100;
    var inner = vp / Math.max(1e-6, kpVal) * Math.log(1 + Math.exp(kpVal * (1 / muVal + vg / Math.sqrt(kvbVal + vp * vp))));
    return inner > 0 ? Math.pow(inner, 1.4) : 0;
  }

  function processTriodeBuffer(samples, drive, sagCoeff) {
    var drv = drive || 2.5;
    var sag = sagCoeff || 0.05;
    var bias = 0;
    var out = new Float64Array(samples.length);
    for (var i = 0; i < samples.length; i += 1) {
      var x = samples[i] * drv;
      if (x > 0.2) bias = bias * 0.99 + sag * (x - 0.2);
      else bias *= 0.995;
      var shifted = x - bias;
      out[i] = Math.tanh(shifted + 0.18 * shifted * shifted);
    }
    return out;
  }

  function mountTriodeLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-triode-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-triode-canvas';
    canvas.width = 640;
    canvas.height = 300;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    korenPlateCurrent: korenPlateCurrent,
    processTriodeBuffer: processTriodeBuffer,
    mountTriodeLab: mountTriodeLab
  };
}));

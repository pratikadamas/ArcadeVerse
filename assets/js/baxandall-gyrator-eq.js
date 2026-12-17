(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBaxandallGyratorEq = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function designShelfBiquad(freq, sampleRate, gainDb, isHigh) {
    var A = Math.pow(10, gainDb / 40);
    var w0 = (2 * Math.PI * freq) / sampleRate;
    var cosW = Math.cos(w0);
    var sinW = Math.sin(w0);
    var alpha = (sinW / 2) * Math.sqrt(2);
    var twoSqrtA = 2 * Math.sqrt(A) * alpha;

    var b0, b1, b2, a0, a1, a2;
    if (isHigh) {
      b0 = A * ((A + 1) + (A - 1) * cosW + twoSqrtA);
      b1 = -2 * A * ((A - 1) + (A + 1) * cosW);
      b2 = A * ((A + 1) + (A - 1) * cosW - twoSqrtA);
      a0 = (A + 1) - (A - 1) * cosW + twoSqrtA;
      a1 = 2 * ((A - 1) - (A + 1) * cosW);
      a2 = (A + 1) - (A - 1) * cosW - twoSqrtA;
    } else {
      b0 = A * ((A + 1) - (A - 1) * cosW + twoSqrtA);
      b1 = 2 * A * ((A - 1) - (A + 1) * cosW);
      b2 = A * ((A + 1) - (A - 1) * cosW - twoSqrtA);
      a0 = (A + 1) + (A - 1) * cosW + twoSqrtA;
      a1 = -2 * ((A - 1) + (A + 1) * cosW);
      a2 = (A + 1) + (A - 1) * cosW - twoSqrtA;
    }
    return {
      b0: b0 / a0, b1: b1 / a0, b2: b2 / a0,
      a1: a1 / a0, a2: a2 / a0
    };
  }

  function evalBiquadMagDb(bq, freq, sampleRate) {
    var w = (2 * Math.PI * freq) / sampleRate;
    var cosW = Math.cos(w);
    var sinW = Math.sin(w);
    var cos2W = Math.cos(2 * w);
    var sin2W = Math.sin(2 * w);

    var numR = bq.b0 + bq.b1 * cosW + bq.b2 * cos2W;
    var numI = -bq.b1 * sinW - bq.b2 * sin2W;
    var denR = 1 + bq.a1 * cosW + bq.a2 * cos2W;
    var denI = -bq.a1 * sinW - bq.a2 * sin2W;

    var mag = Math.sqrt((numR * numR + numI * numI) / Math.max(1e-12, denR * denR + denI * denI));
    return 20 * Math.log10(Math.max(1e-6, mag));
  }

  function mountEqLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-eq-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-eq-canvas';
    canvas.width = 640;
    canvas.height = 300;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    designShelfBiquad: designShelfBiquad,
    evalBiquadMagDb: evalBiquadMagDb,
    mountEqLab: mountEqLab
  };
}));

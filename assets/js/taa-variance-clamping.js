(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTaaVarianceClamping = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function halton(index, base) {
    var result = 0;
    var f = 1 / base;
    var i = index;
    while (i > 0) {
      result += f * (i % base);
      i = Math.floor(i / base);
      f /= base;
    }
    return result;
  }

  function haltonJitter2D(frameIndex) {
    var idx = (frameIndex % 16) + 1;
    return {
      x: halton(idx, 2) - 0.5,
      y: halton(idx, 3) - 0.5
    };
  }

  function rgbToYCoCg(r, g, b) {
    var y = 0.25 * r + 0.5 * g + 0.25 * b;
    var co = 0.5 * r - 0.5 * b;
    var cg = -0.25 * r + 0.5 * g - 0.25 * b;
    return [y, co, cg];
  }

  function yCoCgToRgb(y, co, cg) {
    var r = y + co - cg;
    var g = y + cg;
    var b = y - co - cg;
    return [r, g, b];
  }

  function varianceClampHistory(historyYCoCg, neighborhoodYCoCg, gamma) {
    var g = typeof gamma === 'number' ? gamma : 1.0;
    var n = neighborhoodYCoCg.length || 1;
    var mean = [0, 0, 0];
    var m2 = [0, 0, 0];

    neighborhoodYCoCg.forEach(function (c) {
      mean[0] += c[0]; mean[1] += c[1]; mean[2] += c[2];
      m2[0] += c[0] * c[0]; m2[1] += c[1] * c[1]; m2[2] += c[2] * c[2];
    });

    var out = [0, 0, 0];
    for (var k = 0; k < 3; k += 1) {
      var mu = mean[k] / n;
      var variance = Math.max(0, m2[k] / n - mu * mu);
      var sigma = Math.sqrt(variance);
      var minVal = mu - g * sigma;
      var maxVal = mu + g * sigma;
      out[k] = Math.max(minVal, Math.min(maxVal, historyYCoCg[k]));
    }
    return out;
  }

  function mountTaaLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-taa-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-taa-canvas';
    canvas.width = 640;
    canvas.height = 320;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    haltonJitter2D: haltonJitter2D,
    rgbToYCoCg: rgbToYCoCg,
    yCoCgToRgb: yCoCgToRgb,
    varianceClampHistory: varianceClampHistory,
    mountTaaLab: mountTaaLab
  };
}));

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeOctaverAnalogSynth = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function processOctaveUp(samples, fuzzBlend) {
    var blend = typeof fuzzBlend === 'number' ? fuzzBlend : 0.2;
    var n = samples.length;
    var rect = new Float64Array(n);
    var dc = 0;
    for (var i = 0; i < n; i += 1) {
      var absVal = Math.abs(samples[i]);
      dc = 0.995 * dc + 0.005 * absVal;
      var oct = absVal - dc;
      var fuzz = Math.tanh(samples[i] * 3.0);
      rect[i] = (1 - blend) * oct + blend * fuzz;
    }
    return rect;
  }

  function computeMean(samples) {
    var sum = 0;
    for (var i = 0; i < samples.length; i += 1) sum += samples[i];
    return sum / Math.max(1, samples.length);
  }

  function mountOctaverLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-oct-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-oct-canvas';
    canvas.width = 640;
    canvas.height = 300;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    processOctaveUp: processOctaveUp,
    computeMean: computeMean,
    mountOctaverLab: mountOctaverLab
  };
}));

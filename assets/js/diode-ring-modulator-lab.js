(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDiodeRingModulatorLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function shockleyDiode(v) {
    var clamped = Math.max(-2, Math.min(2, v));
    return Math.tanh(clamped * 2.2) * 0.5;
  }

  function processRingMod(carrier, modulator, mismatch) {
    var mis = typeof mismatch === 'number' ? mismatch : 0;
    var n = Math.min(carrier.length, modulator.length);
    var out = new Float64Array(n);
    for (var i = 0; i < n; i += 1) {
      var c = carrier[i];
      var m = modulator[i];
      var pos = shockleyDiode(c + m) - shockleyDiode(c - m);
      out[i] = pos + mis * c;
    }
    return out;
  }

  function mountRingModLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-drm-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-drm-canvas';
    canvas.width = 640;
    canvas.height = 280;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    shockleyDiode: shockleyDiode,
    processRingMod: processRingMod,
    mountRingModLab: mountRingModLab
  };
}));

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSawariBridgeStringSynth = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function simulateSawariPluck(length, delayLen, pluckForce, damping) {
    var n = Math.max(8, delayLen || 64);
    var force = typeof pluckForce === 'number' ? pluckForce : 0.8;
    var damp = typeof damping === 'number' ? damping : 0.992;
    var buf = new Float64Array(n);
    for (var i = 0; i < n; i += 1) {
      buf[i] = force * Math.sin((Math.PI * i) / n);
    }

    var out = new Float64Array(length);
    var idx = 0;
    for (var s = 0; s < length; s += 1) {
      var nextIdx = (idx + 1) % n;
      var avg = 0.5 * (buf[idx] + buf[nextIdx]) * damp;
      // Sawari bridge grazing nonlinear reflection
      var grazed = avg > 0.25 ? 0.25 + 0.35 * Math.tanh((avg - 0.25) * 3) : avg;
      buf[idx] = grazed;
      out[s] = grazed;
      idx = nextIdx;
    }
    return out;
  }

  function mountSawariLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-sawari-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-sawari-canvas';
    canvas.width = 640;
    canvas.height = 280;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    simulateSawariPluck: simulateSawariPluck,
    mountSawariLab: mountSawariLab
  };
}));

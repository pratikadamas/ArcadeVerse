(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeConeStepMapping = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function buildConeMap(heights) {
    var n = heights.length;
    var cones = new Float64Array(n);
    for (var i = 0; i < n; i += 1) {
      var minRatio = 10.0;
      for (var j = 0; j < n; j += 1) {
        if (i === j) continue;
        var dh = heights[j] - heights[i];
        if (dh > 1e-6) {
          var dist = Math.abs(j - i) / n;
          var ratio = dist / dh;
          if (ratio < minRatio) minRatio = ratio;
        }
      }
      cones[i] = minRatio;
    }
    return cones;
  }

  function traceConeRay(heights, cones, startX, startY, dirX, dirY) {
    var x = startX;
    var y = startY;
    var n = heights.length;
    for (var step = 0; step < 64; step += 1) {
      if (x < 0 || x >= 1 || y < 0) return { hit: false, steps: step };
      var idx = Math.min(n - 1, Math.max(0, Math.floor(x * n)));
      var h = heights[idx];
      if (y <= h) return { hit: true, x: x, y: y, steps: step };
      var coneRatio = cones[idx];
      var dy = Math.max(1e-4, y - h);
      var dt = (dy * coneRatio) / Math.max(1e-4, Math.abs(dirX) + Math.max(0, -dirY) * coneRatio);
      var stepLen = Math.max(0.002, Math.min(0.08, dt));
      x += dirX * stepLen;
      y += dirY * stepLen;
    }
    return { hit: false, steps: 64 };
  }

  function mountConeLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-csm-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-csm-canvas';
    canvas.width = 640;
    canvas.height = 320;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    buildConeMap: buildConeMap,
    traceConeRay: traceConeRay,
    mountConeLab: mountConeLab
  };
}));

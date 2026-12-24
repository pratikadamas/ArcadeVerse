(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxEulerianSmoke = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function shouldAnimate(win, doc) {
    var w = win !== undefined ? win : (typeof window !== 'undefined' ? window : null);
    var d = doc !== undefined ? doc : (typeof document !== 'undefined' ? document : null);
    if (d && d.hidden) return false;
    if (d && d.documentElement && d.documentElement.classList && d.documentElement.classList.contains('a11y-reduced-motion')) {
      return false;
    }
    if (d && d.body && d.body.classList && d.body.classList.contains('arcade-reduced-motion')) {
      return false;
    }
    if (w && typeof w.matchMedia === 'function' && w.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return true;
  }

  function createSmokeGrid(size, opts) {
    var n = Math.max(8, Math.min(64, Math.round(size || 32)));
    var options = opts || {};
    var buoyancy = options.buoyancy !== undefined ? options.buoyancy : 1.8;
    var dissipation = options.dissipation !== undefined ? options.dissipation : 0.985;

    var len = n * n;
    var u = new Float32Array(len);
    var v = new Float32Array(len);
    var p = new Float32Array(len);
    var div = new Float32Array(len);
    var dye = new Float32Array(len);
    var temp = new Float32Array(len);

    function idx(x, y) {
      var cx = Math.max(0, Math.min(n - 1, x));
      var cy = Math.max(0, Math.min(n - 1, y));
      return cy * n + cx;
    }

    function injectSource(cx, cy, radius, density, heat) {
      var r = Math.max(1, radius || 3);
      var r2 = r * r;
      for (var y = Math.max(1, Math.floor(cy - r)); y <= Math.min(n - 2, Math.ceil(cy + r)); y++) {
        for (var x = Math.max(1, Math.floor(cx - r)); x <= Math.min(n - 2, Math.ceil(cx + r)); x++) {
          var d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
          if (d2 <= r2) {
            var i = y * n + x;
            dye[i] = Math.min(1, dye[i] + (density || 0.6));
            temp[i] = Math.min(2, temp[i] + (heat || 0.8));
          }
        }
      }
    }

    function project(iterations) {
      var iters = iterations || 16;
      for (var y = 1; y < n - 1; y++) {
        for (var x = 1; x < n - 1; x++) {
          var i = y * n + x;
          div[i] = -0.5 * (u[i + 1] - u[i - 1] + v[i + n] - v[i - n]);
          p[i] = 0;
        }
      }

      for (var k = 0; k < iters; k++) {
        for (var y2 = 1; y2 < n - 1; y2++) {
          for (var x2 = 1; x2 < n - 1; x2++) {
            var i2 = y2 * n + x2;
            p[i2] = (div[i2] + p[i2 - 1] + p[i2 + 1] + p[i2 - n] + p[i2 + n]) * 0.25;
          }
        }
      }

      for (var y3 = 1; y3 < n - 1; y3++) {
        for (var x3 = 1; x3 < n - 1; x3++) {
          var i3 = y3 * n + x3;
          u[i3] -= 0.5 * (p[i3 + 1] - p[i3 - 1]);
          v[i3] -= 0.5 * (p[i3 + n] - p[i3 - n]);
        }
      }
    }

    function advect(field, dt, damp) {
      var next = new Float32Array(len);
      for (var y = 1; y < n - 1; y++) {
        for (var x = 1; x < n - 1; x++) {
          var i = y * n + x;
          var bx = Math.max(0.5, Math.min(n - 1.5, x - dt * u[i]));
          var by = Math.max(0.5, Math.min(n - 1.5, y - dt * v[i]));
          var x0 = Math.floor(bx);
          var y0 = Math.floor(by);
          var sx = bx - x0;
          var sy = by - y0;
          var v00 = field[idx(x0, y0)];
          var v10 = field[idx(x0 + 1, y0)];
          var v01 = field[idx(x0, y0 + 1)];
          var v11 = field[idx(x0 + 1, y0 + 1)];
          var val = (v00 * (1 - sx) + v10 * sx) * (1 - sy) + (v01 * (1 - sx) + v11 * sx) * sy;
          next[i] = Number.isFinite(val) ? val * damp : 0;
        }
      }
      field.set(next);
    }

    function step(dt) {
      var stepDt = Math.max(0.001, Math.min(0.25, dt || 0.1));
      for (var i = 0; i < len; i++) {
        v[i] -= buoyancy * temp[i] * stepDt;
      }
      project(16);
      advect(u, stepDt, 0.99);
      advect(v, stepDt, 0.99);
      project(16);
      advect(dye, stepDt, dissipation);
      advect(temp, stepDt, dissipation);
    }

    function computeMaxDivergence() {
      var maxD = 0;
      for (var y = 1; y < n - 1; y++) {
        for (var x = 1; x < n - 1; x++) {
          var i = y * n + x;
          var d = Math.abs(0.5 * (u[i + 1] - u[i - 1] + v[i + n] - v[i - n]));
          if (d > maxD) maxD = d;
        }
      }
      return maxD;
    }

    return {
      size: n,
      u: u,
      v: v,
      dye: dye,
      temp: temp,
      injectSource: injectSource,
      project: project,
      step: step,
      computeMaxDivergence: computeMaxDivergence
    };
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '<canvas class="ves-canvas" width="256" height="256" aria-label="Eulerian Smoke Plume"></canvas>';
    var canvas = container.querySelector('.ves-canvas');
    var ctx = canvas.getContext('2d');
    var grid = createSmokeGrid(32);
    var rafId = null;

    function renderFrame() {
      if (!shouldAnimate()) return;
      grid.injectSource(16, 28, 2.5, 0.45, 0.7);
      grid.step(0.12);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var cellW = canvas.width / grid.size;
      var cellH = canvas.height / grid.size;
      for (var y = 0; y < grid.size; y++) {
        for (var x = 0; x < grid.size; x++) {
          var d = Math.min(1, grid.dye[y * grid.size + x]);
          if (d > 0.02) {
            ctx.fillStyle = 'rgba(148, 163, 184, ' + d.toFixed(2) + ')';
            ctx.fillRect(x * cellW, y * cellH, cellW + 0.5, cellH + 0.5);
          }
        }
      }
      rafId = requestAnimationFrame(renderFrame);
    }

    if (shouldAnimate()) {
      rafId = requestAnimationFrame(renderFrame);
    }

    return {
      grid: grid,
      destroy: function () {
        if (rafId) cancelAnimationFrame(rafId);
      }
    };
  }

  return {
    shouldAnimate: shouldAnimate,
    createSmokeGrid: createSmokeGrid,
    mount: mount
  };
});

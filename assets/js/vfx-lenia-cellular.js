(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxLeniaCellular = factory();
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

  function gaussianGrowth(u, mu, sigma) {
    var s = Math.max(1e-4, sigma || 0.015);
    var diff = (u - (mu !== undefined ? mu : 0.15)) / s;
    return 2 * Math.exp(-0.5 * diff * diff) - 1;
  }

  function createLeniaGrid(size, opts) {
    var n = Math.max(16, Math.min(64, Math.round(size || 32)));
    var options = opts || {};
    var R = Math.max(2, Math.min(8, Math.round(options.radius || 5)));
    var mu = options.mu !== undefined ? options.mu : 0.15;
    var sigma = options.sigma !== undefined ? options.sigma : 0.018;
    var dt = options.dt !== undefined ? options.dt : 0.1;

    var grid = new Float32Array(n * n);
    var nextGrid = new Float32Array(n * n);

    // Precompute ring kernel offsets & weights
    var kernel = [];
    var kSum = 0;
    for (var dy = -R; dy <= R; dy++) {
      for (var dx = -R; dx <= R; dx++) {
        var rNorm = Math.hypot(dx, dy) / R;
        if (rNorm <= 1) {
          var bell = Math.exp(-0.5 * Math.pow((rNorm - 0.5) / 0.15, 2));
          if (bell > 1e-4) {
            kernel.push({ dx: dx, dy: dy, w: bell });
            kSum += bell;
          }
        }
      }
    }
    for (var k = 0; k < kernel.length; k++) kernel[k].w /= kSum;

    function seedOrb(cx, cy, rad) {
      var r = rad || 4;
      for (var y = 0; y < n; y++) {
        for (var x = 0; x < n; x++) {
          var d = Math.hypot(x - cx, y - cy);
          if (d <= r) grid[y * n + x] = 0.85 * (1 - d / (r + 1));
        }
      }
    }

    function step() {
      for (var y = 0; y < n; y++) {
        for (var x = 0; x < n; x++) {
          var potential = 0;
          for (var i = 0; i < kernel.length; i++) {
            var kx = (x + kernel[i].dx + n) % n;
            var ky = (y + kernel[i].dy + n) % n;
            potential += grid[ky * n + kx] * kernel[i].w;
          }
          var g = gaussianGrowth(potential, mu, sigma);
          var val = grid[y * n + x] + dt * g;
          nextGrid[y * n + x] = val < 0 ? 0 : (val > 1 ? 1 : val);
        }
      }
      grid.set(nextGrid);
    }

    seedOrb(Math.floor(n / 2), Math.floor(n / 2), 4);

    return {
      size: n,
      grid: grid,
      seedOrb: seedOrb,
      step: step
    };
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '<canvas class="vlc-canvas" width="256" height="256" aria-label="Lenia Bio-Orb Visualizer"></canvas>';
    var canvas = container.querySelector('.vlc-canvas');
    var ctx = canvas.getContext('2d');
    var sim = createLeniaGrid(32);
    var rafId = null;

    function drawFrame() {
      if (shouldAnimate()) sim.step();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var cw = canvas.width / sim.size;
      var ch = canvas.height / sim.size;
      for (var y = 0; y < sim.size; y++) {
        for (var x = 0; x < sim.size; x++) {
          var v = sim.grid[y * sim.size + x];
          if (v > 0.02) {
            ctx.fillStyle = 'rgba(56, 189, 248, ' + v.toFixed(2) + ')';
            ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
          }
        }
      }
      if (shouldAnimate()) {
        rafId = requestAnimationFrame(drawFrame);
      }
    }

    drawFrame();

    return {
      sim: sim,
      destroy: function () {
        if (rafId) cancelAnimationFrame(rafId);
      }
    };
  }

  return {
    shouldAnimate: shouldAnimate,
    gaussianGrowth: gaussianGrowth,
    createLeniaGrid: createLeniaGrid,
    mount: mount
  };
});

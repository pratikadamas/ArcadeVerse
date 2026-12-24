(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxFermatSpiral = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GOLDEN_ANGLE_DEG = 137.50776405003785;
  var GOLDEN_ANGLE_RAD = (GOLDEN_ANGLE_DEG * Math.PI) / 180;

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

  function generateFermatSpiral(count, opts) {
    var n = Math.max(0, Math.min(2000, Math.round(count || 0)));
    if (n === 0) return [];
    var options = opts || {};
    var c = options.scale !== undefined ? options.scale : 6.0;
    var phase = Number.isFinite(options.phase) ? options.phase : 0;
    var dots = [];

    for (var i = 0; i < n; i++) {
      var theta = i * GOLDEN_ANGLE_RAD;
      var r = c * Math.sqrt(i);
      var wave = 0.5 * (1 + Math.sin(r * 0.12 - phase));
      dots.push({
        i: i,
        r: r,
        theta: theta,
        x: r * Math.cos(theta),
        y: r * Math.sin(theta),
        dotRadius: 1.2 + wave * 2.2
      });
    }
    return dots;
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '<canvas class="vfs-canvas" width="280" height="280" aria-label="Fermat Spiral Sunflower Bloom"></canvas>';
    var canvas = container.querySelector('.vfs-canvas');
    var ctx = canvas.getContext('2d');
    var phase = 0;
    var rafId = null;

    function drawFrame() {
      var dots = generateFermatSpiral(220, { scale: 7.5, phase: phase });
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var cx = canvas.width * 0.5;
      var cy = canvas.height * 0.5;
      ctx.fillStyle = '#fbbf24';
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        ctx.beginPath();
        ctx.arc(cx + d.x, cy + d.y, d.dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      if (shouldAnimate()) {
        phase += 0.08;
        rafId = requestAnimationFrame(drawFrame);
      }
    }

    drawFrame();

    return {
      destroy: function () {
        if (rafId) cancelAnimationFrame(rafId);
      }
    };
  }

  return {
    GOLDEN_ANGLE_DEG: GOLDEN_ANGLE_DEG,
    GOLDEN_ANGLE_RAD: GOLDEN_ANGLE_RAD,
    shouldAnimate: shouldAnimate,
    generateFermatSpiral: generateFermatSpiral,
    mount: mount
  };
});

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxRadialDotWave = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_SAMPLES = 900;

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

  function sampleWaveField(cols, rows, sources, phase) {
    var c = Math.max(1, Math.min(30, Math.round(cols || 24)));
    var r = Math.max(1, Math.min(30, Math.round(rows || 24)));
    while (c * r > MAX_SAMPLES) {
      if (c >= r) c--;
      else r--;
    }

    var srcs = Array.isArray(sources) && sources.length > 0
      ? sources
      : [{ x: 0.35, y: 0.45, k: 26 }, { x: 0.65, y: 0.55, k: 26 }];
    var t = Number.isFinite(phase) ? phase : 0;

    var dots = [];
    for (var iy = 0; iy < r; iy++) {
      var ny = (iy + 0.5) / r;
      for (var ix = 0; ix < c; ix++) {
        var nx = (ix + 0.5) / c;
        var sum = 0;
        for (var s = 0; s < srcs.length; s++) {
          var dist = Math.hypot(nx - srcs[s].x, ny - srcs[s].y);
          sum += Math.sin(dist * (srcs[s].k || 24) - t);
        }
        var amp = sum / srcs.length;
        var radius = 0.5 + (amp + 1) * 1.8;
        dots.push({ nx: nx, ny: ny, amp: amp, radius: radius });
      }
    }

    return { cols: c, rows: r, dots: dots };
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '<canvas class="vrdw-canvas" width="320" height="240" aria-label="Radial Dot-Matrix Wave Backdrop"></canvas>';
    var canvas = container.querySelector('.vrdw-canvas');
    var ctx = canvas.getContext('2d');
    var phase = 0;
    var rafId = null;

    function drawFrame() {
      var field = sampleWaveField(24, 18, null, phase);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#38bdf8';
      for (var i = 0; i < field.dots.length; i++) {
        var d = field.dots[i];
        ctx.beginPath();
        ctx.arc(d.nx * canvas.width, d.ny * canvas.height, d.radius, 0, Math.PI * 2);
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
    MAX_SAMPLES: MAX_SAMPLES,
    shouldAnimate: shouldAnimate,
    sampleWaveField: sampleWaveField,
    mount: mount
  };
});

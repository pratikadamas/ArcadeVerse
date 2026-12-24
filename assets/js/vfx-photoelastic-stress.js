(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxPhotoelasticStress = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function evaluatePrincipalStressDiff(x, y, loads, minRadius) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error('Evaluation coordinates x and y must be finite numbers.');
    }
    if (!Array.isArray(loads) || loads.length === 0) {
      throw new Error('Loads must be a non-empty array.');
    }
    var rMin = typeof minRadius === 'number' && minRadius > 0 ? minRadius : 8;

    var sxx = 0;
    var syy = 0;
    var txy = 0;

    for (var i = 0; i < loads.length; i++) {
      var ld = loads[i];
      if (!ld || !Number.isFinite(ld.x) || !Number.isFinite(ld.y) || !Number.isFinite(ld.force)) {
        throw new Error('Each load must have finite x, y, and force.');
      }
      var dx = x - ld.x;
      var dy = y - ld.y;
      var r = Math.max(rMin, Math.hypot(dx, dy));
      var r4 = r * r * r * r;
      var factor = (-2 * ld.force) / (Math.PI * r4);

      sxx += factor * dx * dx * dy;
      syy += factor * dy * dy * dy;
      txy += factor * dx * dy * dy;
    }

    var diff = Math.hypot(sxx - syy, 2 * txy);
    return Number.isFinite(diff) ? diff : 0;
  }

  function stressToIsochromaticRgb(stressDiff, fringeConstant) {
    if (!Number.isFinite(stressDiff) || stressDiff < 0) {
      throw new Error('stressDiff must be a non-negative finite number.');
    }
    var k = typeof fringeConstant === 'number' && fringeConstant > 0 ? fringeConstant : 18;
    var delta = stressDiff * k;

    var r = Math.pow(Math.sin((Math.PI * delta) / 0.65), 2);
    var g = Math.pow(Math.sin((Math.PI * delta) / 0.532), 2);
    var b = Math.pow(Math.sin((Math.PI * delta) / 0.45), 2);

    return [
      Math.round(r * 255),
      Math.round(g * 255),
      Math.round(b * 255)
    ];
  }

  function isReducedMotionActive() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return true;
      }
    }
    if (typeof document !== 'undefined') {
      if (document.documentElement && document.documentElement.classList.contains('a11y-reduced-motion')) {
        return true;
      }
      if (document.body && document.body.classList.contains('arcade-reduced-motion')) {
        return true;
      }
    }
    return false;
  }

  function mount(container) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var baseForce = 120;
    var phase = 0;
    var rafId = null;

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'vps-root';
    rootEl.innerHTML =
      '<div class="vps-header">' +
      '  <div class="vps-title">Photoelastic Birefringence Fringe Canvas</div>' +
      '  <label class="vps-label">Load <input type="range" data-role="force" min="40" max="240" step="10" value="120"></label>' +
      '</div>' +
      '<canvas class="vps-canvas" width="240" height="240" role="img" aria-label="Photoelastic isochromatic fringe disk"></canvas>';

    container.appendChild(rootEl);

    var canvas = rootEl.querySelector('.vps-canvas');
    var ctx = canvas.getContext('2d');
    var forceSlider = rootEl.querySelector('[data-role="force"]');
    var imgData = ctx.createImageData(canvas.width, canvas.height);

    function drawFrame() {
      var w = canvas.width;
      var h = canvas.height;
      var cx = w / 2;
      var cy = h / 2;
      var radius = w * 0.44;
      var dynamicForce = isReducedMotionActive()
        ? baseForce
        : baseForce * (0.85 + 0.15 * Math.sin(phase));

      var loads = [
        { x: cx, y: cy - radius, force: dynamicForce },
        { x: cx, y: cy + radius, force: -dynamicForce }
      ];

      var data = imgData.data;
      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          var idx = (y * w + x) * 4;
          var dist = Math.hypot(x - cx, y - cy);
          if (dist > radius) {
            data[idx] = 0;
            data[idx + 1] = 0;
            data[idx + 2] = 0;
            data[idx + 3] = 0;
          } else {
            var diff = evaluatePrincipalStressDiff(x, y, loads, 10);
            var rgb = stressToIsochromaticRgb(diff, 22);
            data[idx] = rgb[0];
            data[idx + 1] = rgb[1];
            data[idx + 2] = rgb[2];
            data[idx + 3] = 255;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    function tick() {
      drawFrame();
      if (!isReducedMotionActive()) {
        phase += 0.06;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    forceSlider.addEventListener('input', function () {
      baseForce = parseFloat(forceSlider.value);
      drawFrame();
    });

    tick();

    return {
      destroy: function () {
        if (rafId !== null && typeof window !== 'undefined') {
          window.cancelAnimationFrame(rafId);
        }
        container.innerHTML = '';
      }
    };
  }

  return {
    evaluatePrincipalStressDiff: evaluatePrincipalStressDiff,
    stressToIsochromaticRgb: stressToIsochromaticRgb,
    isReducedMotionActive: isReducedMotionActive,
    mount: mount
  };
}));

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxPrismDispersion = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function cauchyIOR(wavelengthNm, A, B) {
    if (!Number.isFinite(wavelengthNm) || wavelengthNm < 200 || wavelengthNm > 2000) {
      throw new Error('wavelengthNm must be a finite number between 200 and 2000.');
    }
    var a = typeof A === 'number' ? A : 1.522;
    var b = typeof B === 'number' ? B : 0.00459;
    var um = wavelengthNm / 1000;
    return a + b / (um * um);
  }

  function normalize(v) {
    var len = Math.hypot(v.x, v.y);
    if (len < 1e-12) return { x: 1, y: 0 };
    return { x: v.x / len, y: v.y / len };
  }

  /**
   * Vector Snell's law with Total Internal Reflection (TIR) handling.
   */
  function refractRay(dir, normal, n1, n2) {
    var d = normalize(dir);
    var n = normalize(normal);
    var cosI = -(d.x * n.x + d.y * n.y);
    if (cosI < 0) {
      n = { x: -n.x, y: -n.y };
      cosI = -cosI;
    }
    var eta = n1 / n2;
    var k = 1 - eta * eta * (1 - cosI * cosI);
    if (k < 0) {
      // Total internal reflection
      var rx = d.x + 2 * cosI * n.x;
      var ry = d.y + 2 * cosI * n.y;
      return { tir: true, dir: normalize({ x: rx, y: ry }) };
    }
    var cosT = Math.sqrt(k);
    var tx = eta * d.x + (eta * cosI - cosT) * n.x;
    var ty = eta * d.y + (eta * cosI - cosT) * n.y;
    return { tir: false, dir: normalize({ x: tx, y: ty }) };
  }

  function intersectRaySegment(origin, dir, p1, p2) {
    var rx = dir.x;
    var ry = dir.y;
    var sx = p2.x - p1.x;
    var sy = p2.y - p1.y;
    var denom = rx * sy - ry * sx;
    if (Math.abs(denom) < 1e-10) return null;

    var qpx = p1.x - origin.x;
    var qpy = p1.y - origin.y;
    var t = (qpx * sy - qpy * sx) / denom;
    var u = (qpx * ry - qpy * rx) / denom;

    if (t > 1e-5 && u >= -1e-6 && u <= 1 + 1e-6) {
      var nx = sy;
      var ny = -sx;
      return {
        t: t,
        point: { x: origin.x + t * rx, y: origin.y + t * ry },
        normal: normalize({ x: nx, y: ny })
      };
    }
    return null;
  }

  function createTrianglePrism(cx, cy, radius, angleRad) {
    var verts = [];
    for (var i = 0; i < 3; i++) {
      var a = angleRad + (i * 2 * Math.PI) / 3 - Math.PI / 2;
      verts.push({
        x: cx + radius * Math.cos(a),
        y: cy + radius * Math.sin(a)
      });
    }
    return verts;
  }

  function tracePrismRay(origin, dir, prismVerts, wavelengthNm, maxBounces) {
    var nGlass = cauchyIOR(wavelengthNm);
    var bounces = typeof maxBounces === 'number' ? maxBounces : 6;
    var currOrigin = { x: origin.x, y: origin.y };
    var currDir = normalize(dir);
    var inside = false;
    var pathPoints = [{ x: currOrigin.x, y: currOrigin.y }];

    for (var b = 0; b < bounces; b++) {
      var bestHit = null;
      for (var i = 0; i < prismVerts.length; i++) {
        var p1 = prismVerts[i];
        var p2 = prismVerts[(i + 1) % prismVerts.length];
        var hit = intersectRaySegment(currOrigin, currDir, p1, p2);
        if (hit && (!bestHit || hit.t < bestHit.t)) {
          bestHit = hit;
        }
      }
      if (!bestHit) break;

      pathPoints.push(bestHit.point);
      var n1 = inside ? nGlass : 1.0;
      var n2 = inside ? 1.0 : nGlass;
      var res = refractRay(currDir, bestHit.normal, n1, n2);
      if (!res.tir) {
        inside = !inside;
      }
      currOrigin = {
        x: bestHit.point.x + res.dir.x * 1e-3,
        y: bestHit.point.y + res.dir.y * 1e-3
      };
      currDir = res.dir;
    }

    pathPoints.push({
      x: currOrigin.x + currDir.x * 300,
      y: currOrigin.y + currDir.y * 300
    });
    return pathPoints;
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

  var SPECTRUM_BANDS = [
    { nm: 650, color: 'rgba(239, 68, 68, 0.85)' },
    { nm: 590, color: 'rgba(249, 115, 22, 0.85)' },
    { nm: 560, color: 'rgba(234, 179, 8, 0.85)' },
    { nm: 520, color: 'rgba(34, 197, 94, 0.85)' },
    { nm: 470, color: 'rgba(59, 130, 246, 0.85)' },
    { nm: 420, color: 'rgba(139, 92, 246, 0.85)' }
  ];

  function mount(container) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var angleDeg = 12;
    var phase = 0;
    var rafId = null;

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'vpd-root';
    rootEl.innerHTML =
      '<div class="vpd-header">' +
      '  <div class="vpd-title">Cauchy Spectral Dispersion Prism</div>' +
      '  <label class="vpd-label">Prism Angle <input type="range" data-role="angle" min="-45" max="45" step="1" value="12"></label>' +
      '</div>' +
      '<canvas class="vpd-canvas" width="440" height="240" role="img" aria-label="Spectral dispersion prism canvas"></canvas>';

    container.appendChild(rootEl);

    var canvas = rootEl.querySelector('.vpd-canvas');
    var ctx = canvas.getContext('2d');
    var angleSlider = rootEl.querySelector('[data-role="angle"]');

    function drawFrame() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var effectiveDeg = isReducedMotionActive() ? angleDeg : angleDeg + 4 * Math.sin(phase);
      var prism = createTrianglePrism(200, 130, 75, (effectiveDeg * Math.PI) / 180);

      ctx.beginPath();
      ctx.moveTo(prism[0].x, prism[0].y);
      ctx.lineTo(prism[1].x, prism[1].y);
      ctx.lineTo(prism[2].x, prism[2].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.stroke();

      var origin = { x: 20, y: 120 };
      var dir = { x: 1, y: 0.08 };

      for (var i = 0; i < SPECTRUM_BANDS.length; i++) {
        var band = SPECTRUM_BANDS[i];
        var pts = tracePrismRay(origin, dir, prism, band.nm, 6);
        ctx.beginPath();
        for (var k = 0; k < pts.length; k++) {
          if (k === 0) ctx.moveTo(pts[k].x, pts[k].y);
          else ctx.lineTo(pts[k].x, pts[k].y);
        }
        ctx.strokeStyle = band.color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    function tick() {
      drawFrame();
      if (!isReducedMotionActive()) {
        phase += 0.03;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    angleSlider.addEventListener('input', function () {
      angleDeg = parseFloat(angleSlider.value);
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
    cauchyIOR: cauchyIOR,
    refractRay: refractRay,
    intersectRaySegment: intersectRaySegment,
    createTrianglePrism: createTrianglePrism,
    tracePrismRay: tracePrismRay,
    isReducedMotionActive: isReducedMotionActive,
    mount: mount
  };
}));

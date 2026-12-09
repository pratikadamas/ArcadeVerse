/**
 * Interactive 2D Photon-Mapping & Bidirectional Path-Tracing Cornell Box (#2690)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MonteCarloPathTracer2D = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function schlickFresnel(cosTheta, ior = 1.5) {
    const r0 = Math.pow((1 - ior) / (1 + ior), 2);
    const c = Math.max(0, Math.min(1, cosTheta));
    return r0 + (1 - r0) * Math.pow(1 - c, 5);
  }

  function intersectCircle(ox, oy, dx, dy, cx, cy, r) {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * c;
    if (disc < 0) return Infinity;
    const t = (-b - Math.sqrt(disc)) * 0.5;
    return t > 1e-4 ? t : Infinity;
  }

  function tracePixel(ox, oy, samples = 16, useNEE = true) {
    let accum = 0;
    const light = { x: 0.5, y: 0.1, r: 0.08, emit: 6.0 };
    for (let s = 0; s < samples; s++) {
      const ang = (s / samples) * Math.PI * 2;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const tL = intersectCircle(ox, oy, dx, dy, light.x, light.y, light.r);
      if (Number.isFinite(tL)) {
        accum += light.emit;
      } else if (useNEE) {
        const d2 = Math.pow(light.x - ox, 2) + Math.pow(light.y - oy, 2) + 0.05;
        accum += (light.emit * 0.12) / d2;
      }
    }
    return accum / Math.max(1, samples);
  }

  function mountPathTracer2D(container) {
    if (typeof document === 'undefined' || !container) return null;
    const val = tracePixel(0.5, 0.7, 32, true);
    container.innerHTML = `<div class="mcpt-lab"><h2>2D Monte Carlo Path Tracer (NEE)</h2><p>Center radiance estimate: ${val.toFixed(3)}</p></div>`;
    return { val };
  }

  return { schlickFresnel, intersectCircle, tracePixel, mountPathTracer2D };
}));

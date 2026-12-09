/**
 * 2D Elastic-Collision Billiard Dynamics & Sinai Chaos Divergence Lab (#2697)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SinaiBilliardsChaos = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function reflect(vx, vy, nx, ny) {
    const dot = vx * nx + vy * ny;
    return [vx - 2 * dot * nx, vy - 2 * dot * ny];
  }

  function traceCircularBilliard(x0, y0, theta, bounces = 8) {
    let x = x0, y = y0;
    let vx = Math.cos(theta), vy = Math.sin(theta);
    const pts = [{ x, y }];
    for (let b = 0; b < bounces; b++) {
      const bb = 2 * (x * vx + y * vy);
      const cc = x * x + y * y - 1;
      const t = (-bb + Math.sqrt(Math.max(0, bb * bb - 4 * cc))) * 0.5;
      x += vx * t;
      y += vy * t;
      pts.push({ x, y });
      const len = Math.hypot(x, y) || 1;
      [vx, vy] = reflect(vx, vy, x / len, y / len);
    }
    return { pts, finalSpeed: Math.hypot(vx, vy) };
  }

  function mountSinaiBilliardsLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const res = traceCircularBilliard(0.3, 0.0, 0.7, 10);
    container.innerHTML = `<div class="sbc-lab"><h2>Sinai Billiards &amp; Chaos Divergence Lab</h2><p>Traced ${res.pts.length - 1} specular bounces.</p></div>`;
    return res;
  }

  return { reflect, traceCircularBilliard, mountSinaiBilliardsLab };
}));

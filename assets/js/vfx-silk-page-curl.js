/* ============================================================================
 * ArcadeVerse — Silk Page Curl & Spring-Mesh Cloth Peel Navigation Transition
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxSilkPageCurl = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  /**
   * Compute fold line and curled corner geometry for a page of size (w, h)
   * given pointer/peel position (px, py) from the bottom-right corner.
   */
  function computeCurlGeometry(w, h, px, py) {
    const cx = Math.max(0, Math.min(w, px));
    const cy = Math.max(0, Math.min(h, py));
    const dx = w - cx;
    const dy = h - cy;
    const dist = Math.max(1e-4, Math.hypot(dx, dy));
    const nx = dx / dist;
    const ny = dy / dist;
    const midX = (w + cx) * 0.5;
    const midY = (h + cy) * 0.5;
    const foldRadius = Math.min(60, dist * 0.25);

    return {
      corner: { x: cx, y: cy },
      midpoint: { x: midX, y: midY },
      normal: { x: nx, y: ny },
      foldRadius,
      progress: Math.min(1, dist / Math.hypot(w, h))
    };
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxSilkPageCurl: container not found');

    const canvas = document.createElement('canvas');
    canvas.className = 'av-silk-curl-overlay';
    const rect = el.getBoundingClientRect();
    canvas.width = rect.width || options.width || 720;
    canvas.height = rect.height || options.height || 440;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    let targetProgress = 0;
    let currentProgress = 0;
    let rafId = 0;

    function drawCurl(p) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      if (p <= 0.005) return;

      const px = w * (1 - p * 0.9);
      const py = h * (1 - p * 0.65);
      const geom = computeCurlGeometry(w, h, px, py);

      // Shadow under curled flap
      ctx.save();
      ctx.fillStyle = `rgba(2, 6, 23, ${0.45 * (1 - p * 0.4)})`;
      ctx.beginPath();
      ctx.moveTo(w, h);
      ctx.lineTo(geom.corner.x, geom.corner.y);
      ctx.lineTo(w, geom.midpoint.y - (w - geom.midpoint.x) * (geom.normal.x / (geom.normal.y || 0.001)));
      ctx.closePath();
      ctx.fill();

      // Curled silk backside gradient
      const grad = ctx.createLinearGradient(geom.corner.x, geom.corner.y, geom.midpoint.x, geom.midpoint.y);
      grad.addColorStop(0, '#e2e8f0');
      grad.addColorStop(0.5, '#cbd5e1');
      grad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(geom.corner.x, geom.corner.y);
      ctx.lineTo(w, h - geom.foldRadius * 2);
      ctx.lineTo(w - geom.foldRadius * 2, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function tick() {
      currentProgress += (targetProgress - currentProgress) * 0.16;
      drawCurl(currentProgress);
      if (Math.abs(targetProgress - currentProgress) > 0.002) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function peelTo(progress) {
      targetProgress = Math.max(0, Math.min(1, progress));
      cancelAnimationFrame(rafId);
      tick();
    }

    return {
      peelTo,
      destroy() {
        cancelAnimationFrame(rafId);
        canvas.remove();
      }
    };
  }

  return { computeCurlGeometry, attach };
});

/* ============================================================================
 * ArcadeVerse — Camera Iris Aperture & Staggered Diamond-Tile Reveal Engine
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxIrisShutterWipe = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function buildIrisPolygon(cx, cy, radius, blades = 8, rotation = 0) {
    const n = Math.max(5, Math.floor(blades));
    const verts = [];
    for (let i = 0; i < n; i++) {
      const a = rotation + (i / n) * Math.PI * 2;
      verts.push({
        x: cx + Math.cos(a) * radius,
        y: cy + Math.sin(a) * radius
      });
    }
    return verts;
  }

  function computeDiamondStagger(cols, rows, progress) {
    const p = Math.max(0, Math.min(1, progress));
    const tiles = [];
    const maxDiag = Math.max(1, cols + rows - 2);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const delay = ((r + c) / maxDiag) * 0.6;
        const local = Math.max(0, Math.min(1, (p - delay) / 0.4));
        tiles.push({ r, c, delay, scale: local });
      }
    }
    return tiles;
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxIrisShutterWipe: container not found');

    const canvas = document.createElement('canvas');
    canvas.className = 'av-iris-wipe-overlay';
    const rect = el.getBoundingClientRect();
    canvas.width = rect.width || options.width || 720;
    canvas.height = rect.height || options.height || 420;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    let rafId = 0;

    function trigger(mode = 'iris', durationMs = 520) {
      cancelAnimationFrame(rafId);
      const reduced = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }

      const start = performance.now();
      const maxR = Math.hypot(canvas.width, canvas.height) * 0.6;

      function frame(now) {
        const p = Math.min(1, (now - start) / Math.max(1, durationMs));
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        if (mode === 'diamond') {
          const cols = 10;
          const rows = 6;
          const cw = w / cols;
          const ch = h / rows;
          const tiles = computeDiamondStagger(cols, rows, p);
          ctx.fillStyle = '#020617';
          for (const t of tiles) {
            const s = 1 - t.scale;
            if (s <= 0.01) continue;
            const cx = (t.c + 0.5) * cw;
            const cy = (t.r + 0.5) * ch;
            const rx = cw * 0.72 * s;
            const ry = ch * 0.72 * s;
            ctx.beginPath();
            ctx.moveTo(cx, cy - ry);
            ctx.lineTo(cx + rx, cy);
            ctx.lineTo(cx, cy + ry);
            ctx.lineTo(cx - rx, cy);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          ctx.fillStyle = '#020617';
          ctx.beginPath();
          ctx.rect(0, 0, w, h);
          const poly = buildIrisPolygon(w / 2, h / 2, maxR * p, options.blades || 8, p * 0.6);
          poly.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.closePath();
          ctx.fill('evenodd');
        }

        if (p < 1) rafId = requestAnimationFrame(frame);
      }
      rafId = requestAnimationFrame(frame);
    }

    return {
      trigger,
      destroy() {
        cancelAnimationFrame(rafId);
        canvas.remove();
      }
    };
  }

  return { buildIrisPolygon, computeDiamondStagger, attach };
});

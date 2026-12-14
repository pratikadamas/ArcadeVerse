/* ============================================================================
 * ArcadeVerse — Glass Shatter Voronoi Impact Fracture & Gravity Shard Overlay
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxGlassShatter = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Generate radial Voronoi-like fracture shards around an impact point (ix, iy)
   * within a bounding box (width x height).
   */
  function generateShards(width, height, ix, iy, options = {}) {
    const rng = mulberry32(options.seed ?? 1337);
    const rings = options.rings || 4;
    const sectors = options.sectors || 12;
    const shards = [];

    const ringRadii = [0];
    const maxR = Math.hypot(width, height);
    for (let r = 1; r <= rings; r++) {
      ringRadii.push((r / rings) * maxR * 0.75);
    }

    for (let r = 0; r < rings; r++) {
      const r0 = ringRadii[r];
      const r1 = ringRadii[r + 1];
      for (let s = 0; s < sectors; s++) {
        const a0 = (s / sectors) * Math.PI * 2 + (rng() - 0.5) * 0.15;
        const a1 = ((s + 1) / sectors) * Math.PI * 2 + (rng() - 0.5) * 0.15;

        const pts = r === 0
          ? [
              { x: ix, y: iy },
              { x: ix + Math.cos(a0) * r1, y: iy + Math.sin(a0) * r1 },
              { x: ix + Math.cos(a1) * r1, y: iy + Math.sin(a1) * r1 }
            ]
          : [
              { x: ix + Math.cos(a0) * r0, y: iy + Math.sin(a0) * r0 },
              { x: ix + Math.cos(a0) * r1, y: iy + Math.sin(a0) * r1 },
              { x: ix + Math.cos(a1) * r1, y: iy + Math.sin(a1) * r1 },
              { x: ix + Math.cos(a1) * r0, y: iy + Math.sin(a1) * r0 }
            ];

        const cx = pts.reduce((sum, p) => sum + p.x, 0) / pts.length;
        const cy = pts.reduce((sum, p) => sum + p.y, 0) / pts.length;
        const angle = Math.atan2(cy - iy, cx - ix);
        const speed = 120 + (1 - r / rings) * 260 + rng() * 90;

        shards.push({
          pts: pts.map((p) => ({ x: p.x - cx, y: p.y - cy })),
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 80,
          angle: 0,
          omega: (rng() - 0.5) * 6,
          alpha: 1
        });
      }
    }
    return shards;
  }

  function stepShards(shards, dt = 0.016, gravity = 680) {
    for (const s of shards) {
      s.vy += gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.angle += s.omega * dt;
      s.alpha = Math.max(0, s.alpha - dt * 0.65);
    }
  }

  function triggerShatter(targetEl, ix, iy, options = {}) {
    const rect = targetEl.getBoundingClientRect();
    const width = rect.width || options.width || 640;
    const height = rect.height || options.height || 360;

    const canvas = document.createElement('canvas');
    canvas.className = 'av-shatter-overlay';
    canvas.width = width;
    canvas.height = height;
    targetEl.style.position = targetEl.style.position || 'relative';
    targetEl.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const shards = generateShards(width, height, ix ?? width / 2, iy ?? height / 2, options);
    let rafId = 0;

    function tick() {
      stepShards(shards, 0.016);
      ctx.clearRect(0, 0, width, height);
      let alive = false;
      for (const s of shards) {
        if (s.alpha <= 0.01) continue;
        alive = true;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        s.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (alive) {
        rafId = requestAnimationFrame(tick);
      } else {
        canvas.remove();
      }
    }

    tick();
    return { destroy() { cancelAnimationFrame(rafId); canvas.remove(); } };
  }

  return { generateShards, stepShards, triggerShatter };
});

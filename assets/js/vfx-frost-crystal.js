/* ============================================================================
 * ArcadeVerse — Frost Crystal Dendrite Boundary Freeze & Warm Thaw Edge Effect
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxFrostCrystal = factory();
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

  function prefersReducedMotion() {
    return typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /**
   * Generate deterministic dendritic ice crystal branches growing inward
   * from the 4 perimeter edges of a (width x height) viewport.
   */
  function generateDendriteSeeds(width, height, count = 28, seed = 2026) {
    const rng = mulberry32(seed);
    const branches = [];
    const maxReach = Math.min(width, height) * 0.24;

    for (let i = 0; i < count; i++) {
      const edge = i % 4;
      let x = 0;
      let y = 0;
      let baseAngle = 0;

      if (edge === 0) {
        x = rng() * width;
        y = 0;
        baseAngle = Math.PI * 0.5 + (rng() - 0.5) * 0.6;
      } else if (edge === 1) {
        x = width;
        y = rng() * height;
        baseAngle = Math.PI + (rng() - 0.5) * 0.6;
      } else if (edge === 2) {
        x = rng() * width;
        y = height;
        baseAngle = -Math.PI * 0.5 + (rng() - 0.5) * 0.6;
      } else {
        x = 0;
        y = rng() * height;
        baseAngle = (rng() - 0.5) * 0.6;
      }

      const length = maxReach * (0.45 + rng() * 0.55);
      const subBranches = [];
      const subCount = 3 + Math.floor(rng() * 4);
      for (let s = 1; s <= subCount; s++) {
        const t = s / (subCount + 1);
        const side = s % 2 === 0 ? 1 : -1;
        subBranches.push({
          t,
          angleOffset: side * (0.45 + rng() * 0.35),
          lengthRatio: 0.25 + (1 - t) * 0.3
        });
      }

      branches.push({
        x,
        y,
        angle: baseAngle,
        length,
        subBranches
      });
    }
    return branches;
  }

  function evaluateBranchTip(branch, progress) {
    const p = Math.max(0, Math.min(1, progress));
    const len = branch.length * p;
    return {
      x: branch.x + Math.cos(branch.angle) * len,
      y: branch.y + Math.sin(branch.angle) * len,
      length: len
    };
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxFrostCrystal: container not found');

    const canvas = document.createElement('canvas');
    canvas.className = 'av-frost-overlay';
    const rect = el.getBoundingClientRect();
    canvas.width = rect.width || options.width || 720;
    canvas.height = rect.height || options.height || 420;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const branches = generateDendriteSeeds(canvas.width, canvas.height, options.count || 32, options.seed || 2026);
    let progress = 0;
    let target = 0;
    let rafId = 0;
    let enabled = options.enabled !== false;

    function draw() {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      if (!enabled || progress <= 0.005) return;

      // Frosted vignette border
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      grad.addColorStop(0, 'rgba(186, 230, 253, 0)');
      grad.addColorStop(1, `rgba(186, 230, 253, ${(0.28 * progress).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = `rgba(224, 242, 254, ${(0.85 * progress).toFixed(3)})`;
      ctx.lineCap = 'round';

      for (const b of branches) {
        const tip = evaluateBranchTip(b, progress);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.stroke();

        ctx.lineWidth = 1.0;
        for (const sub of b.subBranches) {
          if (progress <= sub.t) continue;
          const subP = Math.min(1, (progress - sub.t) / (1 - sub.t));
          const sx = b.x + Math.cos(b.angle) * (b.length * sub.t);
          const sy = b.y + Math.sin(b.angle) * (b.length * sub.t);
          const subLen = b.length * sub.lengthRatio * subP;
          const subAng = b.angle + sub.angleOffset;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(subAng) * subLen, sy + Math.sin(subAng) * subLen);
          ctx.stroke();
        }
      }
    }

    function tick() {
      if (prefersReducedMotion()) {
        progress = target;
        draw();
        return;
      }
      progress += (target - progress) * 0.12;
      draw();
      if (Math.abs(target - progress) > 0.004) {
        rafId = requestAnimationFrame(tick);
      } else {
        progress = target;
        draw();
      }
    }

    return {
      freeze() {
        target = 1;
        cancelAnimationFrame(rafId);
        tick();
      },
      thaw() {
        target = 0;
        cancelAnimationFrame(rafId);
        tick();
      },
      setEnabled(v) {
        enabled = Boolean(v);
        draw();
      },
      destroy() {
        cancelAnimationFrame(rafId);
        canvas.remove();
      }
    };
  }

  return { generateDendriteSeeds, evaluateBranchTip, attach };
});

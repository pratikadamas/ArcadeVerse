/* ============================================================================
 * ArcadeVerse — Wet-Windshield Raindrop Streaks & Coalescing Glass Bead Overlay
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxRaindropWindshield = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  class RaindropSim {
    constructor(width, height, maxDrops = 90) {
      this.w = width;
      this.h = height;
      this.maxDrops = maxDrops;
      this.drops = [];
    }

    spawn(x, y, radius = 2.5) {
      if (this.drops.length >= this.maxDrops) return null;
      const d = { x, y, r: radius, vy: 0 };
      this.drops.push(d);
      return d;
    }

    coalesce() {
      for (let i = 0; i < this.drops.length; i++) {
        const a = this.drops[i];
        if (!a) continue;
        for (let j = i + 1; j < this.drops.length; j++) {
          const b = this.drops[j];
          if (!b) continue;
          const dist = Math.hypot(b.x - a.x, b.y - a.y);
          if (dist < a.r + b.r) {
            // Area/volume conservation: r_new = sqrt(r1^2 + r2^2)
            a.r = Math.min(12, Math.hypot(a.r, b.r));
            a.vy = Math.max(a.vy, b.vy);
            this.drops.splice(j, 1);
            j--;
          }
        }
      }
    }

    step(dt = 0.016, slipThreshold = 4.2) {
      this.coalesce();
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const d = this.drops[i];
        if (d.r >= slipThreshold) {
          d.vy = Math.min(240, d.vy + d.r * 28 * dt);
          d.y += d.vy * dt;
        }
        if (d.y - d.r > this.h) {
          this.drops.splice(i, 1);
        }
      }
    }
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxRaindropWindshield: container not found');

    const canvas = document.createElement('canvas');
    canvas.className = 'av-raindrop-overlay';
    const rect = el.getBoundingClientRect();
    canvas.width = rect.width || options.width || 720;
    canvas.height = rect.height || options.height || 420;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const sim = new RaindropSim(canvas.width, canvas.height, options.maxDrops || 90);
    let rafId = 0;
    let enabled = options.enabled !== false;

    function tick() {
      const reduced = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!enabled || reduced) return;

      if (Math.random() < 0.35) {
        sim.spawn(Math.random() * canvas.width, Math.random() * canvas.height * 0.85, 2 + Math.random() * 2.5);
      }
      sim.step(0.016);

      for (const d of sim.drops) {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.32)';
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      rafId = requestAnimationFrame(tick);
    }

    tick();
    return {
      sim,
      setEnabled(v) {
        enabled = Boolean(v);
        cancelAnimationFrame(rafId);
        if (enabled) tick();
        else ctx.clearRect(0, 0, canvas.width, canvas.height);
      },
      destroy() {
        cancelAnimationFrame(rafId);
        canvas.remove();
      }
    };
  }

  return { RaindropSim, attach };
});

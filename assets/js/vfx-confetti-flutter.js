/* ============================================================================
 * ArcadeVerse — Aerodynamic Flutter Confetti Cannon & Object-Pooled Burst
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxConfettiFlutter = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#f43f5e', '#a78bfa'];

  class ConfettiPool {
    constructor(capacity = 120) {
      this.capacity = capacity;
      this.pool = Array.from({ length: capacity }, () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        roll: 0,
        vRoll: 0,
        color: COLORS[0]
      }));
    }

    launch(originX, originY, count = 60) {
      let spawned = 0;
      for (const p of this.pool) {
        if (p.active) continue;
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
        const speed = 220 + Math.random() * 260;
        p.active = true;
        p.x = originX;
        p.y = originY;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.roll = Math.random() * Math.PI * 2;
        p.vRoll = (Math.random() - 0.5) * 12;
        p.color = COLORS[spawned % COLORS.length];
        if (++spawned >= count) break;
      }
      return spawned;
    }

    step(dt = 0.016, viewportHeight = 600, gravity = 520, drag = 0.985) {
      let activeCount = 0;
      for (const p of this.pool) {
        if (!p.active) continue;
        p.vx *= drag;
        p.vy = p.vy * drag + gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.roll += p.vRoll * dt;

        if (p.y > viewportHeight + 24) {
          p.active = false;
        } else {
          activeCount++;
        }
      }
      return activeCount;
    }
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxConfettiFlutter: container not found');

    const canvas = document.createElement('canvas');
    canvas.className = 'av-confetti-overlay';
    const rect = el.getBoundingClientRect();
    canvas.width = rect.width || options.width || 720;
    canvas.height = rect.height || options.height || 420;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const pool = new ConfettiPool(options.capacity || 120);
    let rafId = 0;

    function tick() {
      const alive = pool.step(0.016, canvas.height);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pool.pool) {
        if (!p.active) continue;
        const scaleY = Math.cos(p.roll);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(1, scaleY);
        ctx.fillStyle = p.color;
        ctx.fillRect(-4, -3, 8, 6);
        ctx.restore();
      }
      if (alive > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    }

    function burst(x = canvas.width / 2, y = canvas.height * 0.75, count = 60) {
      const reduced = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return;
      pool.launch(x, y, count);
      if (!rafId) tick();
    }

    return {
      pool,
      burst,
      destroy() {
        cancelAnimationFrame(rafId);
        canvas.remove();
      }
    };
  }

  return { ConfettiPool, attach };
});

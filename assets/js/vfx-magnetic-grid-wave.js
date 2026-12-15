/* ============================================================================
 * ArcadeVerse — Magnetic Pointer Repulsion Grid Wave & Ambient Dot Matrix FX
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxMagneticGridWave = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function computeRepulsion(ox, oy, px, py, radius = 140, strength = 26) {
    const dx = ox - px;
    const dy = oy - py;
    const dist = Math.hypot(dx, dy);
    if (dist >= radius || dist < 1e-4) return { tx: ox, ty: oy };
    const falloff = Math.pow(1 - dist / radius, 2);
    const mag = strength * falloff;
    return {
      tx: ox + (dx / dist) * mag,
      ty: oy + (dy / dist) * mag
    };
  }

  class DotLattice {
    constructor(width, height, spacing = 28) {
      this.dots = [];
      for (let y = spacing * 0.5; y < height; y += spacing) {
        for (let x = spacing * 0.5; x < width; x += spacing) {
          this.dots.push({ ox: x, oy: y, x, y, vx: 0, vy: 0 });
        }
      }
    }

    step(pointer, radius = 140, strength = 26) {
      let maxMotion = 0;
      for (const d of this.dots) {
        const target = pointer
          ? computeRepulsion(d.ox, d.oy, pointer.x, pointer.y, radius, strength)
          : { tx: d.ox, ty: d.oy };
        d.vx = (d.vx + (target.tx - d.x) * 0.18) * 0.78;
        d.vy = (d.vy + (target.ty - d.y) * 0.18) * 0.78;
        d.x += d.vx;
        d.y += d.vy;
        maxMotion = Math.max(maxMotion, Math.abs(d.vx) + Math.abs(d.vy) + Math.abs(target.tx - d.x));
      }
      return maxMotion > 0.05;
    }
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxMagneticGridWave: container not found');

    const canvas = document.createElement('canvas');
    canvas.className = 'av-magnetic-grid-overlay';
    const rect = el.getBoundingClientRect();
    canvas.width = rect.width || options.width || 720;
    canvas.height = rect.height || options.height || 400;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const lattice = new DotLattice(canvas.width, canvas.height, options.spacing || 28);
    let pointer = null;
    let rafId = 0;

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
      for (const d of lattice.dots) {
        ctx.beginPath();
        ctx.arc(d.x, d.y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function tick() {
      const active = lattice.step(pointer, options.radius || 140, options.strength || 26);
      draw();
      if (active) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    }

    function onMove(e) {
      const reduced = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return;
      const r = canvas.getBoundingClientRect();
      pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (!rafId) tick();
    }

    function onLeave() {
      pointer = null;
      if (!rafId) tick();
    }

    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    draw();

    return {
      lattice,
      destroy() {
        cancelAnimationFrame(rafId);
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerleave', onLeave);
        canvas.remove();
      }
    };
  }

  return { computeRepulsion, DotLattice, attach };
});

/* ============================================================================
 * ArcadeVerse — Radial Shockwave Ring Lens & Quadratic Trauma Camera Shake FX
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxShockwaveTrauma = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  class TraumaShake {
    constructor(options = {}) {
      this.trauma = 0;
      this.decay = options.decay ?? 1.8;
      this.maxOffset = options.maxOffset ?? 16;
      this.maxAngleDeg = options.maxAngleDeg ?? 3.5;
      this.time = 0;
    }

    addTrauma(amount) {
      this.trauma = Math.max(0, Math.min(1, this.trauma + (Number(amount) || 0)));
    }

    step(dt = 0.016) {
      this.time += dt;
      this.trauma = Math.max(0, this.trauma - this.decay * dt);
      if (this.trauma <= 0) {
        return { x: 0, y: 0, angleDeg: 0, active: false };
      }
      const shake = this.trauma * this.trauma; // Quadratic trauma
      const x = Math.sin(this.time * 47.3) * this.maxOffset * shake;
      const y = Math.cos(this.time * 53.7) * this.maxOffset * shake;
      const angleDeg = Math.sin(this.time * 39.1) * this.maxAngleDeg * shake;
      return { x, y, angleDeg, active: true };
    }
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxShockwaveTrauma: container not found');

    const canvas = document.createElement('canvas');
    canvas.className = 'av-shockwave-overlay';
    const rect = el.getBoundingClientRect();
    canvas.width = rect.width || options.width || 720;
    canvas.height = rect.height || options.height || 420;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const shake = new TraumaShake(options);
    const rings = [];
    let rafId = 0;

    function isReduced() {
      return typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function tick() {
      const st = shake.step(0.016);
      if (!isReduced() && st.active) {
        el.style.transform = `translate(${st.x.toFixed(2)}px, ${st.y.toFixed(2)}px) rotate(${st.angleDeg.toFixed(2)}deg)`;
      } else {
        el.style.transform = '';
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.radius += r.speed;
        r.alpha -= 0.032;
        if (r.alpha <= 0) {
          rings.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(56, 189, 248, ${r.alpha.toFixed(3)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(248, 250, 252, ${(r.alpha * 0.6).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (st.active || rings.length > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    }

    function trigger(x = canvas.width / 2, y = canvas.height / 2, trauma = 0.65) {
      if (isReduced()) return;
      shake.addTrauma(trauma);
      rings.push({ x, y, radius: 8, speed: 9, alpha: 0.9 });
      if (!rafId) tick();
    }

    return {
      shake,
      trigger,
      destroy() {
        cancelAnimationFrame(rafId);
        el.style.transform = '';
        canvas.remove();
      }
    };
  }

  return { TraumaShake, attach };
});

/* ============================================================================
 * ArcadeVerse — Sumi-e Ink-Wash Wet Paper Capillary Bleed & Mask Reveal Studio
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxInkWashReveal = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  class InkWashGrid {
    constructor(width = 48, height = 32, anisotropy = [0.25, 0.25, 0.25, 0.25]) {
      this.w = width;
      this.h = height;
      this.ink = new Float32Array(width * height);
      this.next = new Float32Array(width * height);
      const sum = anisotropy.reduce((a, b) => a + Math.max(0, b), 0) || 1;
      this.weights = anisotropy.map((v) => Math.max(0, v) / sum);
    }

    seed(x, y, amount = 1.0) {
      const cx = Math.max(0, Math.min(this.w - 1, Math.floor(x)));
      const cy = Math.max(0, Math.min(this.h - 1, Math.floor(y)));
      this.ink[cy * this.w + cx] += Math.max(0, amount);
    }

    totalMass() {
      let sum = 0;
      for (let i = 0; i < this.ink.length; i++) sum += this.ink[i];
      return sum;
    }

    step(rate = 0.35) {
      const r = Math.max(0, Math.min(0.95, rate));
      const [wN, wE, wS, wW] = this.weights;
      this.next.fill(0);

      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          const i = y * this.w + x;
          const val = this.ink[i];
          if (val <= 0) continue;

          const stay = val * (1 - r);
          const bleed = val * r;
          this.next[i] += stay;

          const ny = Math.max(0, y - 1);
          const sy = Math.min(this.h - 1, y + 1);
          const wx = Math.max(0, x - 1);
          const ex = Math.min(this.w - 1, x + 1);

          this.next[ny * this.w + x] += bleed * wN;
          this.next[y * this.w + ex] += bleed * wE;
          this.next[sy * this.w + x] += bleed * wS;
          this.next[y * this.w + wx] += bleed * wW;
        }
      }

      const tmp = this.ink;
      this.ink = this.next;
      this.next = tmp;
    }
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxInkWashReveal: container not found');

    const canvas = document.createElement('canvas');
    canvas.className = 'av-inkwash-overlay';
    const gw = options.gridWidth || 48;
    const gh = options.gridHeight || 32;
    canvas.width = gw;
    canvas.height = gh;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(gw, gh);
    const grid = new InkWashGrid(gw, gh, [0.22, 0.28, 0.22, 0.28]);
    let rafId = 0;

    function trigger(sx = gw / 2, sy = gh / 2) {
      cancelAnimationFrame(rafId);
      const reduced = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        canvas.style.opacity = '0';
        return;
      }

      grid.ink.fill(0);
      grid.seed(sx, sy, 28);
      let frames = 0;

      function tick() {
        grid.step(0.45);
        for (let i = 0; i < grid.ink.length; i++) {
          const alpha = Math.max(0, 255 - Math.min(255, Math.floor(grid.ink[i] * 220)));
          const p = i * 4;
          img.data[p] = 15;
          img.data[p + 1] = 23;
          img.data[p + 2] = 42;
          img.data[p + 3] = alpha;
        }
        ctx.putImageData(img, 0, 0);
        if (++frames < 75) rafId = requestAnimationFrame(tick);
      }
      tick();
    }

    return {
      grid,
      trigger,
      destroy() {
        cancelAnimationFrame(rafId);
        canvas.remove();
      }
    };
  }

  return { InkWashGrid, attach };
});

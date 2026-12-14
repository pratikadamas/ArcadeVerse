/* ============================================================================
 * ArcadeVerse — Chromatic RGB Channel Split & Scanline Tear Transition Burst
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxChromaticSplit = factory();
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

  function computeEnvelope(progress, decayRate = 4.5) {
    const p = Math.max(0, Math.min(1, progress));
    return Math.exp(-decayRate * p) * (1 - p);
  }

  function clampDisplacement(value, maxPx = 28) {
    return Math.max(-maxPx, Math.min(maxPx, Number(value) || 0));
  }

  function generateScanlineSlices(height, count = 10, maxOffset = 24, seed = 1337) {
    const rng = mulberry32(seed);
    const slices = [];
    for (let i = 0; i < count; i++) {
      const y = Math.floor(rng() * Math.max(1, height - 8));
      const h = 2 + Math.floor(rng() * 14);
      const offset = clampDisplacement((rng() * 2 - 1) * maxOffset, maxOffset);
      slices.push({ y, h, offset });
    }
    return slices;
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxChromaticSplit: container not found');

    const canvas = document.createElement('canvas');
    canvas.className = 'av-chromatic-overlay';
    const rect = el.getBoundingClientRect();
    canvas.width = rect.width || options.width || 720;
    canvas.height = rect.height || options.height || 400;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    let rafId = 0;
    let enabled = options.enabled !== false;

    function trigger(durationMs = 420, maxOffset = 22) {
      cancelAnimationFrame(rafId);
      if (!enabled || prefersReducedMotion()) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      const start = performance.now();
      const seedBase = Math.floor(start) & 0xffff;

      function frame(now) {
        const p = Math.min(1, (now - start) / Math.max(1, durationMs));
        const env = computeEnvelope(p);
        const shift = clampDisplacement(env * maxOffset, maxOffset);

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (p < 1 && env > 0.01) {
          const slices = generateScanlineSlices(canvas.height, 12, shift, seedBase + Math.floor(p * 30));
          for (const s of slices) {
            ctx.fillStyle = `rgba(244, 63, 94, ${0.22 * env})`;
            ctx.fillRect(Math.max(0, s.offset), s.y, canvas.width, s.h);
            ctx.fillStyle = `rgba(34, 211, 238, ${0.22 * env})`;
            ctx.fillRect(Math.min(0, -s.offset), s.y, canvas.width, s.h);
          }
          rafId = requestAnimationFrame(frame);
        }
      }
      rafId = requestAnimationFrame(frame);
    }

    return {
      trigger,
      setEnabled(v) { enabled = Boolean(v); },
      destroy() {
        cancelAnimationFrame(rafId);
        canvas.remove();
      }
    };
  }

  return { computeEnvelope, clampDisplacement, generateScanlineSlices, attach };
});

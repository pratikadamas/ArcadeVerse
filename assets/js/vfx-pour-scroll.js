/* ============================================================================
 * ArcadeVerse — Pour Scroll Viscous Liquid Meniscus & Ink-Cascade Reveal Engine
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxPourScroll = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function computeMeniscusWave(progress, segments = 24, amplitude = 14) {
    const p = Math.max(0, Math.min(1, progress));
    const amp = amplitude * Math.sin(p * Math.PI);
    const points = [];
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const wave = Math.sin(u * Math.PI * 3 + p * 8) * amp;
      points.push({ u, yOffset: wave });
    }
    return points;
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxPourScroll: container not found');

    const canvas = document.createElement('canvas');
    canvas.className = 'av-pour-scroll-overlay';
    const rect = el.getBoundingClientRect();
    canvas.width = rect.width || options.width || 720;
    canvas.height = rect.height || options.height || 400;
    el.style.position = el.style.position || 'relative';
    el.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    let progress = 0;

    function render(p) {
      progress = Math.max(0, Math.min(1, p));
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      if (progress <= 0.005) return;

      const baseY = progress * h;
      const wave = computeMeniscusWave(progress, 28, 16);

      ctx.fillStyle = options.color || 'rgba(14, 165, 233, 0.25)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      for (let i = wave.length - 1; i >= 0; i--) {
        ctx.lineTo(wave[i].u * w, baseY + wave[i].yOffset);
      }
      ctx.closePath();
      ctx.fill();
    }

    function onScroll() {
      const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
      render(el.scrollTop / maxScroll);
    }

    el.addEventListener('scroll', onScroll, { passive: true });
    render(0);

    return {
      render,
      destroy() {
        el.removeEventListener('scroll', onScroll);
        canvas.remove();
      }
    };
  }

  return { computeMeniscusWave, attach };
});

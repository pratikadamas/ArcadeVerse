/* ============================================================================
 * ArcadeVerse — Parallax 3D Card Depth-Layer Separation & Specular Sheen Sweep
 * Pure Vanilla JS/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxParallaxDepthTilt = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function clampTilt(deg, maxDeg = 12) {
    return Math.max(-maxDeg, Math.min(maxDeg, Number(deg) || 0));
  }

  function computeTiltAngles(relX, relY, maxDeg = 12) {
    const nx = Math.max(-1, Math.min(1, relX * 2 - 1));
    const ny = Math.max(-1, Math.min(1, relY * 2 - 1));
    return {
      rotateX: clampTilt(-ny * maxDeg, maxDeg),
      rotateY: clampTilt(nx * maxDeg, maxDeg),
      sheenX: Math.round(relX * 100),
      sheenY: Math.round(relY * 100)
    };
  }

  function attach(cardEl, options = {}) {
    const el = typeof cardEl === 'string' ? document.querySelector(cardEl) : cardEl;
    if (!el) throw new Error('VfxParallaxDepthTilt: element not found');

    const maxDeg = options.maxDeg ?? 12;
    el.classList.add('av-parallax-card');

    function isReducedOrTouch() {
      if (typeof window === 'undefined') return true;
      const reduced = typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const coarse = typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      return reduced || coarse;
    }

    function onMove(e) {
      if (isReducedOrTouch()) return;
      const rect = el.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
      const t = computeTiltAngles(relX, relY, maxDeg);
      el.style.transform = `perspective(800px) rotateX(${t.rotateX.toFixed(2)}deg) rotateY(${t.rotateY.toFixed(2)}deg)`;
      el.style.setProperty('--av-sheen-x', `${t.sheenX}%`);
      el.style.setProperty('--av-sheen-y', `${t.sheenY}%`);
    }

    function onLeave() {
      el.style.transform = 'perspective(800px) rotateX(0deg) rotateY(0deg)';
    }

    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);

    return {
      destroy() {
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerleave', onLeave);
        el.style.transform = '';
        el.classList.remove('av-parallax-card');
      }
    };
  }

  return { clampTilt, computeTiltAngles, attach };
});

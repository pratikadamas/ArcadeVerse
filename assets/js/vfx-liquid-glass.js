/* ============================================================================
 * ArcadeVerse — Liquid Glass Snell Refraction Lens, Specular Rim & Pill-Morph
 * Pure Vanilla JS/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxLiquidGlass = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  /**
   * Compute Snell's Law refraction angle (in radians) from incidence angle theta1.
   */
  function snellRefract(theta1, n1 = 1.0, n2 = 1.5) {
    const sinT2 = (n1 / n2) * Math.sin(theta1);
    if (Math.abs(sinT2) > 1) return null; // Total internal reflection
    return Math.asin(sinT2);
  }

  function computeSpecularAngle(nx, ny, lx = -0.6, ly = -0.8) {
    const lenN = Math.hypot(nx, ny) || 1;
    const lenL = Math.hypot(lx, ly) || 1;
    const dot = (nx / lenN) * (lx / lenL) + (ny / lenN) * (ly / lenL);
    return Math.max(0, Math.min(1, dot));
  }

  function attach(element, options = {}) {
    const el = typeof element === 'string' ? document.querySelector(element) : element;
    if (!el) throw new Error('VfxLiquidGlass: element not found');

    el.classList.add('av-liquid-glass');

    function onMove(e) {
      const rect = el.getBoundingClientRect();
      const ux = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const uy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      const spec = computeSpecularAngle(ux, uy);
      const angleDeg = Math.round((Math.atan2(uy, ux) * 180) / Math.PI + 135);
      el.style.setProperty('--av-glass-angle', `${angleDeg}deg`);
      el.style.setProperty('--av-glass-spec', spec.toFixed(3));
      if (options.morph) {
        const rx = 20 + Math.abs(ux) * 8;
        const ry = 20 + Math.abs(uy) * 8;
        el.style.borderRadius = `${rx.toFixed(1)}px / ${ry.toFixed(1)}px`;
      }
    }

    el.addEventListener('pointermove', onMove);
    return {
      destroy() {
        el.removeEventListener('pointermove', onMove);
        el.classList.remove('av-liquid-glass');
      }
    };
  }

  return { snellRefract, computeSpecularAngle, attach };
});

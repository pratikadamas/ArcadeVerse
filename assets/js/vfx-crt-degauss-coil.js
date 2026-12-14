/* ============================================================================
 * ArcadeVerse — CRT Monitor Degauss Coil Toroidal Shimmer & Wobble Recovery FX
 * Pure Vanilla JS/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxCrtDegaussCoil = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function computeDegaussState(progress, maxWobblePx = 14, freq = 26) {
    const p = Math.max(0, Math.min(1, progress));
    const envelope = Math.exp(-5.2 * p) * (1 - p);
    const wobbleX = Math.sin(p * freq) * maxWobblePx * envelope;
    const wobbleY = Math.cos(p * freq * 0.85) * (maxWobblePx * 0.45) * envelope;
    const hueDeg = ((Math.sin(p * freq * 0.6) * 180 * envelope) % 360 + 360) % 360;
    const scale = 1 + Math.sin(p * freq * 0.5) * 0.035 * envelope;
    return { envelope, wobbleX, wobbleY, hueDeg, scale };
  }

  function attach(element, options = {}) {
    const el = typeof element === 'string' ? document.querySelector(element) : element;
    if (!el) throw new Error('VfxCrtDegaussCoil: element not found');

    el.classList.add('av-crt-degauss-target');
    const cooldownMs = options.cooldownMs ?? 600;
    let lastTrigger = -Infinity;
    let rafId = 0;

    function isReduced() {
      return typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function trigger(durationMs = 850) {
      const now = performance.now();
      if (now - lastTrigger < cooldownMs) return false;
      lastTrigger = now;

      cancelAnimationFrame(rafId);
      if (isReduced()) {
        el.style.transform = '';
        el.style.filter = '';
        return true;
      }

      const start = now;
      function frame(tNow) {
        const p = Math.min(1, (tNow - start) / Math.max(1, durationMs));
        const st = computeDegaussState(p);
        if (p < 1 && st.envelope > 0.005) {
          el.style.transform = `translate(${st.wobbleX.toFixed(2)}px, ${st.wobbleY.toFixed(2)}px) scale(${st.scale.toFixed(4)})`;
          el.style.filter = `hue-rotate(${st.hueDeg.toFixed(1)}deg) saturate(${(1 + st.envelope * 0.8).toFixed(2)})`;
          rafId = requestAnimationFrame(frame);
        } else {
          el.style.transform = '';
          el.style.filter = '';
        }
      }
      rafId = requestAnimationFrame(frame);
      return true;
    }

    return {
      trigger,
      destroy() {
        cancelAnimationFrame(rafId);
        el.style.transform = '';
        el.style.filter = '';
        el.classList.remove('av-crt-degauss-target');
      }
    };
  }

  return { computeDegaussState, attach };
});

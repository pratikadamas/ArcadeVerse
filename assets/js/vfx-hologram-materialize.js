/* ============================================================================
 * ArcadeVerse — Hologram Wire-Trace Materializer & Vertical Scan Beam Reveal
 * Pure Vanilla JS/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxHologramMaterialize = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function computeScanState(progress) {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    return {
      beamYPercent: p * 100,
      revealClipPercent: p * 100,
      wireOpacity: p < 0.85 ? 1 - p * 0.6 : Math.max(0, (1 - p) * 3.33),
      done: p >= 1
    };
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxHologramMaterialize: container not found');

    const beam = document.createElement('div');
    beam.className = 'av-hologram-beam';
    el.classList.add('av-hologram-host');
    el.appendChild(beam);

    let rafId = 0;

    function trigger(durationMs = 420) {
      cancelAnimationFrame(rafId);
      const reduced = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (reduced) {
        beam.style.display = 'none';
        el.style.clipPath = 'none';
        return;
      }

      beam.style.display = 'block';
      const start = performance.now();

      function frame(now) {
        const p = Math.min(1, (now - start) / Math.max(1, durationMs));
        const st = computeScanState(p);
        beam.style.top = `${st.beamYPercent.toFixed(1)}%`;
        beam.style.opacity = st.wireOpacity.toFixed(3);
        el.style.clipPath = `inset(0 0 ${(100 - st.revealClipPercent).toFixed(1)}% 0)`;

        if (!st.done) {
          rafId = requestAnimationFrame(frame);
        } else {
          beam.style.display = 'none';
          el.style.clipPath = 'none';
        }
      }
      rafId = requestAnimationFrame(frame);
    }

    return {
      trigger,
      destroy() {
        cancelAnimationFrame(rafId);
        el.style.clipPath = '';
        el.classList.remove('av-hologram-host');
        beam.remove();
      }
    };
  }

  return { computeScanState, attach };
});

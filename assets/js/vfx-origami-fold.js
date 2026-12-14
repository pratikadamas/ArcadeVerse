/* ============================================================================
 * ArcadeVerse — Kinetic Origami Crease-Fold & Multi-Panel Card Unfold Sequencer
 * Pure Vanilla JS/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxOrigamiFold = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function computePanelPhases(progress, panelCount, inverse = false) {
    const p = Math.max(0, Math.min(1, progress));
    const n = Math.max(1, panelCount);
    const phases = [];
    for (let i = 0; i < n; i++) {
      const idx = inverse ? n - 1 - i : i;
      const start = (idx / n) * 0.65;
      const span = 1 - 0.65;
      const local = Math.max(0, Math.min(1, (p - start) / Math.max(1e-6, span)));
      const angleDeg = (1 - local) * 90;
      const luminance = Math.max(0.25, Math.cos((angleDeg * Math.PI) / 180));
      phases.push({ index: i, local, angleDeg, luminance });
    }
    return phases;
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxOrigamiFold: container not found');

    el.classList.add('av-origami-container');
    const panels = Array.from(el.children);
    panels.forEach((p, idx) => {
      p.classList.add('av-origami-panel');
      p.dataset.origamiIdx = String(idx);
    });

    let rafId = 0;
    let reduced = typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function applyProgress(progress, inverse = false) {
      const phases = computePanelPhases(progress, panels.length, inverse);
      for (const ph of phases) {
        const panel = panels[ph.index];
        if (!panel) continue;
        if (reduced) {
          panel.style.transform = 'none';
          panel.style.opacity = String(progress > 0.05 ? 1 : 0);
        } else {
          const axis = options.axis === 'Y' ? 'rotateY' : 'rotateX';
          panel.style.transform = `perspective(900px) ${axis}(-${ph.angleDeg.toFixed(2)}deg)`;
          panel.style.filter = `brightness(${ph.luminance.toFixed(3)})`;
        }
      }
    }

    function animate(unfold = true, durationMs = 480) {
      cancelAnimationFrame(rafId);
      if (reduced) {
        applyProgress(unfold ? 1 : 0, !unfold);
        return;
      }
      const start = performance.now();
      function frame(now) {
        const t = Math.min(1, (now - start) / Math.max(1, durationMs));
        const p = unfold ? t : 1 - t;
        applyProgress(p, !unfold);
        if (t < 1) rafId = requestAnimationFrame(frame);
      }
      rafId = requestAnimationFrame(frame);
    }

    return {
      unfold: (ms) => animate(true, ms),
      fold: (ms) => animate(false, ms),
      destroy() {
        cancelAnimationFrame(rafId);
        el.classList.remove('av-origami-container');
      }
    };
  }

  return { computePanelPhases, attach };
});

/**
 * Smooth Font-Size Stepper (100% / 115% / 130%) in Accessibility Hub (#2724)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FontScaleStepper = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const STORAGE_KEY = 'arcadeverse_font_scale';
  const STEPS = [1.0, 1.15, 1.3];

  function clampScale(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 1.0;
    return Math.max(1.0, Math.min(1.3, num));
  }

  function createFontScaleController(opts = {}) {
    const storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const rootEl = opts.rootEl || (typeof document !== 'undefined' ? document.documentElement : null);

    function getScale() {
      if (!storage) return 1.0;
      try {
        const raw = storage.getItem(STORAGE_KEY);
        return raw ? clampScale(parseFloat(raw)) : 1.0;
      } catch (_) {
        return 1.0;
      }
    }

    function setScale(val) {
      const clamped = clampScale(val);
      if (rootEl && rootEl.style && typeof rootEl.style.setProperty === 'function') {
        rootEl.style.setProperty('--av-font-scale', String(clamped));
      }
      if (storage) {
        try { storage.setItem(STORAGE_KEY, String(clamped)); } catch (_) {}
      }
      return clamped;
    }

    function stepNext() {
      const cur = getScale();
      const idx = STEPS.findIndex((s) => Math.abs(s - cur) < 0.01);
      const next = STEPS[(idx + 1) % STEPS.length];
      return setScale(next);
    }

    return { getScale, setScale, stepNext, STEPS };
  }

  function mountFontScaleStepper(container) {
    if (typeof document === 'undefined' || !container) return null;
    const ctrl = createFontScaleController();
    const cur = ctrl.setScale(ctrl.getScale());
    container.innerHTML = `
      <div class="fss-group" role="group" aria-label="Font size scale">
        ${STEPS.map((s) => `<button type="button" class="fss-btn${Math.abs(s - cur) < 0.01 ? ' active' : ''}" data-scale="${s}">${Math.round(s * 100)}%</button>`).join('')}
      </div>
    `;
    container.querySelectorAll('.fss-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = ctrl.setScale(parseFloat(btn.dataset.scale));
        container.querySelectorAll('.fss-btn').forEach((b) =>
          b.classList.toggle('active', Math.abs(parseFloat(b.dataset.scale) - val) < 0.01)
        );
      });
    });
    return { ctrl };
  }

  return { clampScale, createFontScaleController, mountFontScaleStepper, STEPS };
}));

/**
 * Dyslexia-Friendly Typography & Line-Spacing Accessibility Preset Toggle (#2624)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.A11yReadingComfort = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const STORAGE_KEY = 'arcadeverse_a11y_reading_comfort';
  const CLASS_NAME = 'a11y-reading-comfort';

  function createReadingComfortController(opts = {}) {
    const storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const rootEl = opts.rootEl || (typeof document !== 'undefined' ? document.documentElement : null);

    function readState() {
      if (!storage) return false;
      try {
        return storage.getItem(STORAGE_KEY) === '1';
      } catch (_) {
        return false;
      }
    }

    function apply(enabled) {
      if (rootEl && rootEl.classList) {
        rootEl.classList.toggle(CLASS_NAME, Boolean(enabled));
      }
      if (storage) {
        try {
          if (enabled) storage.setItem(STORAGE_KEY, '1');
          else storage.removeItem(STORAGE_KEY);
        } catch (_) {}
      }
      return Boolean(enabled);
    }

    function toggle() {
      return apply(!readState());
    }

    return { readState, apply, toggle, STORAGE_KEY, CLASS_NAME };
  }

  function mountReadingComfortToggle(container) {
    if (typeof document === 'undefined' || !container) return null;
    const ctrl = createReadingComfortController();
    const initial = ctrl.readState();
    ctrl.apply(initial);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'arc-toggle-btn';
    btn.setAttribute('aria-pressed', initial ? 'true' : 'false');
    btn.textContent = initial ? 'Reading Comfort: ON' : 'Reading Comfort: OFF';
    btn.addEventListener('click', () => {
      const next = ctrl.toggle();
      btn.setAttribute('aria-pressed', next ? 'true' : 'false');
      btn.textContent = next ? 'Reading Comfort: ON' : 'Reading Comfort: OFF';
    });
    container.appendChild(btn);
    return { ctrl, btn };
  }

  return { createReadingComfortController, mountReadingComfortToggle };
}));

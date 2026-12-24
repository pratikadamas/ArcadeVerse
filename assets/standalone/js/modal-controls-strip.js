/**
 * In-Modal Game Controls Quick-Reference Drawer Toggle (#2723)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ModalControlsStrip = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const STORAGE_KEY = 'arcadeverse_controls_strip_dismissed';

  const CATEGORY_DEFAULTS = {
    Arcade: ['Arrows / WASD', 'Space', 'Mouse'],
    Racing: ['Arrows / WASD', 'Shift'],
    Puzzle: ['Mouse', 'Click / Drag'],
    Strategy: ['Mouse', 'Click'],
    Simulation: ['Mouse', 'Sliders'],
  };

  function inferKeycaps(game) {
    const cat = (game && game.category) || 'Arcade';
    return CATEGORY_DEFAULTS[cat] || ['Mouse', 'Keyboard'];
  }

  function createControlsStripState(opts = {}) {
    const storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    function isDismissed() {
      if (!storage) return false;
      try { return storage.getItem(STORAGE_KEY) === '1'; } catch (_) { return false; }
    }
    function setDismissed(val) {
      if (!storage) return;
      try {
        if (val) storage.setItem(STORAGE_KEY, '1');
        else storage.removeItem(STORAGE_KEY);
      } catch (_) {}
    }
    return { isDismissed, setDismissed };
  }

  function mountModalControlsStrip(container, game, opts = {}) {
    if (typeof document === 'undefined' || !container) return null;
    const st = createControlsStripState(opts);
    const caps = inferKeycaps(game);

    function render() {
      if (st.isDismissed()) {
        container.innerHTML = `<button type="button" class="mcs-toggle">Show Controls</button>`;
        container.querySelector('.mcs-toggle').addEventListener('click', () => {
          st.setDismissed(false);
          render();
        });
        return;
      }
      container.innerHTML = `
        <div class="mcs-strip">
          <div class="mcs-caps">${caps.map((c) => `<kbd class="mcs-kbd">${c}</kbd>`).join('')}</div>
          <button type="button" class="mcs-dismiss">Hide</button>
        </div>
      `;
      container.querySelector('.mcs-dismiss').addEventListener('click', () => {
        st.setDismissed(true);
        render();
      });
    }

    render();
    return { render };
  }

  return { inferKeycaps, createControlsStripState, mountModalControlsStrip };
}));

/* Issue #4365: Safe HTML Escaping Utility (XSS Defense) */
(function initEscapeHelper_4365() {
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  if (typeof globalThis !== "undefined") globalThis.__avEscapeHtml_4365 = escapeHtml;
})();

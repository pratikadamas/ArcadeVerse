(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePhotosensitiveFlashCap = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'av_a11y_flash_cap';
  var CAP_CLASS = 'av-safe-flash-cap';

  function clampShakeAmplitude(deltaPx, maxPx, enabled) {
    if (!Number.isFinite(deltaPx)) return 0;
    if (!enabled) return deltaPx;
    var limit = Math.max(0, Number.isFinite(maxPx) ? maxPx : 2);
    return Math.max(-limit, Math.min(limit, deltaPx));
  }

  function createFlashCapController(opts) {
    var options = opts || {};
    var storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var win = options.window !== undefined ? options.window : (typeof window !== 'undefined' ? window : null);
    var doc = options.document !== undefined ? options.document : (typeof document !== 'undefined' ? document : null);
    var rootEl = options.rootEl || (doc ? doc.documentElement : null);
    var btnEl = null;

    function readInitial() {
      try {
        if (storage && typeof storage.getItem === 'function') {
          var saved = storage.getItem(STORAGE_KEY);
          if (saved === 'true') return true;
          if (saved === 'false') return false;
        }
      } catch (_) {
        // Ignore storage errors
      }
      if (win && typeof win.matchMedia === 'function') {
        return Boolean(win.matchMedia('(prefers-reduced-motion: reduce)').matches);
      }
      return false;
    }

    function save(val) {
      try {
        if (storage && typeof storage.setItem === 'function') {
          storage.setItem(STORAGE_KEY, val ? 'true' : 'false');
        }
      } catch (_) {
        // Ignore storage errors
      }
    }

    var enabled = readInitial();

    function apply() {
      if (rootEl && rootEl.classList) {
        rootEl.classList.toggle(CAP_CLASS, enabled);
      }
      if (btnEl) {
        btnEl.classList.toggle('is-active', enabled);
        btnEl.setAttribute('aria-pressed', enabled ? 'true' : 'false');
        btnEl.setAttribute('aria-label', enabled ? 'Disable photosensitive flash and shake cap' : 'Enable photosensitive flash and shake cap');
        btnEl.textContent = enabled ? 'Safe Flash Cap: On' : 'Safe Flash Cap: Off';
      }
    }

    function setEnabled(next) {
      enabled = Boolean(next);
      save(enabled);
      apply();
      return enabled;
    }

    function toggle() {
      return setEnabled(!enabled);
    }

    if (doc && doc.createElement) {
      btnEl = doc.createElement('button');
      btnEl.type = 'button';
      btnEl.className = 'pfc-toggle';
      btnEl.addEventListener('click', toggle);
      if (doc.body && doc.body.appendChild) {
        doc.body.appendChild(btnEl);
      }
    }

    apply();

    return {
      isEnabled: function () { return enabled; },
      setEnabled: setEnabled,
      toggle: toggle,
      clampShake: function (deltaPx, maxPx) {
        return clampShakeAmplitude(deltaPx, maxPx, enabled);
      },
      destroy: function () {
        if (rootEl && rootEl.classList) {
          rootEl.classList.remove(CAP_CLASS);
        }
        if (btnEl && btnEl.parentNode) {
          btnEl.parentNode.removeChild(btnEl);
        }
        btnEl = null;
      }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    CAP_CLASS: CAP_CLASS,
    clampShakeAmplitude: clampShakeAmplitude,
    createFlashCapController: createFlashCapController
  };
});

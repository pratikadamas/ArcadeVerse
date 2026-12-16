(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeFocusRingBoost = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'av_a11y_focus_boost';
  var BOOST_CLASS = 'a11y-boost-focus';

  function createFocusBoostController(opts) {
    var options = opts || {};
    var storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var doc = options.document !== undefined ? options.document : (typeof document !== 'undefined' ? document : null);
    var rootEl = options.rootEl || (doc ? doc.documentElement : null);
    var btnEl = null;

    function readSaved() {
      try {
        if (storage && typeof storage.getItem === 'function') {
          return storage.getItem(STORAGE_KEY) === 'true';
        }
      } catch (_) {
        return false;
      }
      return false;
    }

    function writeSaved(val) {
      try {
        if (storage && typeof storage.setItem === 'function') {
          storage.setItem(STORAGE_KEY, val ? 'true' : 'false');
        }
      } catch (_) {
        // Ignore storage quota or privacy mode errors
      }
    }

    var enabled = readSaved();

    function applyState() {
      if (rootEl && rootEl.classList) {
        rootEl.classList.toggle(BOOST_CLASS, enabled);
      }
      if (btnEl) {
        btnEl.classList.toggle('is-active', enabled);
        btnEl.setAttribute('aria-pressed', enabled ? 'true' : 'false');
        btnEl.setAttribute('aria-label', enabled ? 'Disable high-visibility focus ring' : 'Enable high-visibility focus ring');
        btnEl.textContent = enabled ? 'Focus Ring: Boosted' : 'Focus Ring: Standard';
      }
    }

    function setEnabled(next) {
      enabled = Boolean(next);
      writeSaved(enabled);
      applyState();
      return enabled;
    }

    function toggle() {
      return setEnabled(!enabled);
    }

    if (doc && doc.createElement) {
      btnEl = doc.createElement('button');
      btnEl.type = 'button';
      btnEl.className = 'frb-toggle';
      btnEl.addEventListener('click', toggle);
      if (doc.body && doc.body.appendChild) {
        doc.body.appendChild(btnEl);
      }
    }

    applyState();

    return {
      isEnabled: function () { return enabled; },
      setEnabled: setEnabled,
      toggle: toggle,
      destroy: function () {
        if (rootEl && rootEl.classList) {
          rootEl.classList.remove(BOOST_CLASS);
        }
        if (btnEl && btnEl.parentNode) {
          btnEl.parentNode.removeChild(btnEl);
        }
        btnEl = null;
      }
    };
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    createFocusBoostController();
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    BOOST_CLASS: BOOST_CLASS,
    createFocusBoostController: createFocusBoostController
  };
});

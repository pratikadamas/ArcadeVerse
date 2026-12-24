(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeA11yReadingMeasure = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'av_a11y_reading_measure';
  var MEASURE_CLASS = 'a11y-reading-measure';

  function createReadingMeasureController(opts) {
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
        // Ignore storage errors
      }
    }

    var enabled = readSaved();

    function apply() {
      if (rootEl && rootEl.classList) {
        rootEl.classList.toggle(MEASURE_CLASS, enabled);
      }
      if (btnEl) {
        btnEl.classList.toggle('is-active', enabled);
        btnEl.setAttribute('aria-pressed', enabled ? 'true' : 'false');
        btnEl.setAttribute('aria-label', enabled ? 'Disable 65ch reading measure' : 'Enable 65ch reading measure');
        btnEl.textContent = enabled ? 'Reading Measure: 65ch' : 'Reading Measure: Full';
      }
    }

    function setEnabled(next) {
      enabled = Boolean(next);
      writeSaved(enabled);
      apply();
      return enabled;
    }

    function toggle() {
      return setEnabled(!enabled);
    }

    if (doc && doc.createElement) {
      btnEl = doc.createElement('button');
      btnEl.type = 'button';
      btnEl.className = 'arm-toggle';
      btnEl.addEventListener('click', toggle);
      var host = options.container || (doc.body ? doc.body : null);
      if (host && host.appendChild) host.appendChild(btnEl);
    }

    apply();

    return {
      isEnabled: function () { return enabled; },
      setEnabled: setEnabled,
      toggle: toggle,
      destroy: function () {
        if (rootEl && rootEl.classList) {
          rootEl.classList.remove(MEASURE_CLASS);
        }
        if (btnEl && btnEl.parentNode) {
          btnEl.parentNode.removeChild(btnEl);
        }
        btnEl = null;
      }
    };
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    createReadingMeasureController();
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    MEASURE_CLASS: MEASURE_CLASS,
    createReadingMeasureController: createReadingMeasureController
  };
});

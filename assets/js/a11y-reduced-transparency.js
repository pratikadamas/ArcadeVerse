(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeA11yReducedTransparency = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'a11y-reduced-transparency';
  var CLASS_NAME = 'a11y-reduced-transparency';

  function resolveReducedTransparency(storage, matchMediaFn) {
    try {
      var saved = storage ? storage.getItem(STORAGE_KEY) : null;
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch (_) {
      // ignore storage errors
    }
    if (typeof matchMediaFn === 'function') {
      try {
        return Boolean(matchMediaFn('(prefers-reduced-transparency: reduce)').matches);
      } catch (_) {
        return false;
      }
    }
    return false;
  }

  function applyReducedTransparency(rootEl, enabled) {
    if (!rootEl || !rootEl.classList) return false;
    if (enabled) rootEl.classList.add(CLASS_NAME);
    else rootEl.classList.remove(CLASS_NAME);
    return enabled;
  }

  function initReducedTransparency(options) {
    var opts = options || {};
    var storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var rootEl = opts.rootEl || (typeof document !== 'undefined' ? document.documentElement : null);
    var matchFn = opts.matchMedia || (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia.bind(window) : null);

    var enabled = resolveReducedTransparency(storage, matchFn);
    applyReducedTransparency(rootEl, enabled);

    return {
      isEnabled: function () { return enabled; },
      setEnabled: function (next) {
        enabled = Boolean(next);
        try {
          if (storage) storage.setItem(STORAGE_KEY, enabled ? '1' : '0');
        } catch (_) {
          // ignore
        }
        return applyReducedTransparency(rootEl, enabled);
      }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    CLASS_NAME: CLASS_NAME,
    resolveReducedTransparency: resolveReducedTransparency,
    applyReducedTransparency: applyReducedTransparency,
    initReducedTransparency: initReducedTransparency
  };
}));

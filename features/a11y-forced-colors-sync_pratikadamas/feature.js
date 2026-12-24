(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeA11yForcedColorsSync = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'av_a11y_forced_colors_preview';
  var ACTIVE_CLASS = 'av-forced-colors-active';

  function createForcedColorsSync(opts) {
    var options = opts || {};
    var win = options.window !== undefined ? options.window : (typeof window !== 'undefined' ? window : null);
    var doc = options.document !== undefined ? options.document : (typeof document !== 'undefined' ? document : null);
    var storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var rootEl = options.rootEl || (doc ? doc.documentElement : null);

    var mql = win && typeof win.matchMedia === 'function' ? win.matchMedia('(forced-colors: active)') : null;
    var osForced = mql ? Boolean(mql.matches) : false;

    function readPreview() {
      try {
        if (storage && typeof storage.getItem === 'function') {
          return storage.getItem(STORAGE_KEY) === 'true';
        }
      } catch (_) {
        return false;
      }
      return false;
    }

    function writePreview(val) {
      try {
        if (storage && typeof storage.setItem === 'function') {
          storage.setItem(STORAGE_KEY, val ? 'true' : 'false');
        }
      } catch (_) {
        // Ignore storage errors
      }
    }

    var preview = readPreview();

    function apply() {
      var active = osForced || preview;
      if (rootEl && rootEl.classList) {
        rootEl.classList.toggle(ACTIVE_CLASS, active);
      }
      if (typeof options.onChange === 'function') {
        options.onChange({ active: active, osForced: osForced, preview: preview });
      }
    }

    function onMediaChange(evt) {
      osForced = Boolean(evt && evt.matches);
      apply();
    }

    if (mql) {
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onMediaChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(onMediaChange);
      }
    }

    function setPreview(next) {
      preview = Boolean(next);
      writePreview(preview);
      apply();
      return preview;
    }

    function togglePreview() {
      return setPreview(!preview);
    }

    apply();

    return {
      isActive: function () { return osForced || preview; },
      isOsForced: function () { return osForced; },
      isPreview: function () { return preview; },
      setPreview: setPreview,
      togglePreview: togglePreview,
      destroy: function () {
        if (mql) {
          if (typeof mql.removeEventListener === 'function') {
            mql.removeEventListener('change', onMediaChange);
          } else if (typeof mql.removeListener === 'function') {
            mql.removeListener(onMediaChange);
          }
        }
        if (rootEl && rootEl.classList) {
          rootEl.classList.remove(ACTIVE_CLASS);
        }
      }
    };
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    createForcedColorsSync();
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    ACTIVE_CLASS: ACTIVE_CLASS,
    createForcedColorsSync: createForcedColorsSync
  };
});

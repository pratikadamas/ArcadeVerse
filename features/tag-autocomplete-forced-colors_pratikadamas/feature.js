(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TagAutocompleteForcedColors = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MEDIA_QUERY = '(forced-colors: active)';
  var activeCleanup = null;

  function isForcedColorsActive(win) {
    var target = win || (typeof globalThis !== 'undefined' ? globalThis : null);
    if (!target || typeof target.matchMedia !== 'function') {
      return false;
    }
    try {
      return Boolean(target.matchMedia(MEDIA_QUERY).matches);
    } catch (err) {
      return false;
    }
  }

  function applyForcedColorsAttribute(rootEl, active) {
    if (!rootEl || typeof rootEl.setAttribute !== 'function') {
      return false;
    }
    rootEl.setAttribute('data-forced-colors', active ? 'active' : 'none');
    return true;
  }

  function init(options) {
    destroy();
    var opts = options || {};
    var win = opts.window || (typeof window !== 'undefined' ? window : null);
    var rootEl =
      opts.element ||
      (typeof document !== 'undefined' ? document.documentElement : null);

    var mql = null;
    if (win && typeof win.matchMedia === 'function') {
      try {
        mql = win.matchMedia(MEDIA_QUERY);
      } catch (err) {
        mql = null;
      }
    }

    function sync(event) {
      var active = event ? Boolean(event.matches) : Boolean(mql && mql.matches);
      applyForcedColorsAttribute(rootEl, active);
    }

    sync();

    if (mql && typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', sync);
    }

    activeCleanup = function () {
      if (mql && typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', sync);
      }
      activeCleanup = null;
    };

    return {
      isActive: function () {
        return isForcedColorsActive(win);
      },
      destroy: destroy
    };
  }

  function destroy() {
    if (typeof activeCleanup === 'function') {
      activeCleanup();
    }
  }

  return {
    MEDIA_QUERY: MEDIA_QUERY,
    isForcedColorsActive: isForcedColorsActive,
    applyForcedColorsAttribute: applyForcedColorsAttribute,
    init: init,
    destroy: destroy
  };
});


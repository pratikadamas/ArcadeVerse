(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TagAutocompleteOverflowGuard = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MOBILE_BREAKPOINT_SM = 320;
  var MOBILE_BREAKPOINT_MD = 390;
  var activeCleanup = null;

  function hasHorizontalOverflow(doc, win) {
    var d = doc || (typeof document !== 'undefined' ? document : null);
    var w = win || (typeof window !== 'undefined' ? window : null);
    if (!d || !d.documentElement || !w) {
      return false;
    }
    return Number(d.documentElement.scrollWidth) > Number(w.innerWidth);
  }

  function applyResponsiveGuard(rootEl, viewportWidth) {
    if (!rootEl || typeof rootEl.setAttribute !== 'function') {
      return 'desktop';
    }
    var width = Number(viewportWidth);
    var mode = 'desktop';
    if (width <= MOBILE_BREAKPOINT_SM) {
      mode = 'compact-320';
    } else if (width <= MOBILE_BREAKPOINT_MD) {
      mode = 'compact-390';
    }
    rootEl.setAttribute('data-tag-ac-viewport', mode);
    if (rootEl.style) {
      rootEl.style.maxWidth = '100%';
      rootEl.style.overflowX = 'hidden';
    }
    return mode;
  }

  function init(options) {
    destroy();
    var opts = options || {};
    var win = opts.window || (typeof window !== 'undefined' ? window : null);
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);
    var rootEl =
      opts.element ||
      (doc && typeof doc.querySelector === 'function'
        ? doc.querySelector('.tag-autocomplete-container')
        : null);

    function sync() {
      var width = win ? Number(win.innerWidth) : 1024;
      var mode = applyResponsiveGuard(rootEl, width);
      return {
        mode: mode,
        overflow: hasHorizontalOverflow(doc, win)
      };
    }

    sync();

    if (win && typeof win.addEventListener === 'function') {
      win.addEventListener('resize', sync);
    }

    activeCleanup = function () {
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('resize', sync);
      }
      activeCleanup = null;
    };

    return {
      sync: sync,
      hasOverflow: function () {
        return hasHorizontalOverflow(doc, win);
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
    MOBILE_BREAKPOINT_SM: MOBILE_BREAKPOINT_SM,
    MOBILE_BREAKPOINT_MD: MOBILE_BREAKPOINT_MD,
    hasHorizontalOverflow: hasHorizontalOverflow,
    applyResponsiveGuard: applyResponsiveGuard,
    init: init,
    destroy: destroy
  };
});

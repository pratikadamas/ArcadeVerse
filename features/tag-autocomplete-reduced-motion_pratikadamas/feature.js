(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TagAutocompleteReducedMotion = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MEDIA_QUERY = '(prefers-reduced-motion: reduce)';
  var activeCleanup = null;

  function hasClass(el, className) {
    return Boolean(el && el.classList && typeof el.classList.contains === 'function' && el.classList.contains(className));
  }

  function isReducedMotionPreferred(options) {
    var opts = options || {};
    var win = opts.window || (typeof window !== 'undefined' ? window : null);
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);

    if (doc) {
      if (hasClass(doc.documentElement, 'a11y-reduced-motion')) return true;
      if (hasClass(doc.body, 'arcade-reduced-motion')) return true;
    }

    if (win && typeof win.matchMedia === 'function') {
      try {
        return Boolean(win.matchMedia(MEDIA_QUERY).matches);
      } catch (err) {
        return false;
      }
    }
    return false;
  }

  function settleAnimatedElement(el) {
    if (!el || !el.style) return false;
    el.style.transition = 'none';
    el.style.animation = 'none';
    el.style.transform = 'none';
    el.style.opacity = '1';
    return true;
  }

  function init(options) {
    destroy();
    var opts = options || {};
    var win = opts.window || (typeof window !== 'undefined' ? window : null);
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);
    var elements = Array.isArray(opts.elements) ? opts.elements : [];

    var mql = null;
    if (win && typeof win.matchMedia === 'function') {
      try {
        mql = win.matchMedia(MEDIA_QUERY);
      } catch (err) {
        mql = null;
      }
    }

    function sync() {
      var reduced = isReducedMotionPreferred({ window: win, document: doc });
      if (reduced) {
        for (var i = 0; i < elements.length; i++) {
          settleAnimatedElement(elements[i]);
        }
      }
      if (doc && doc.documentElement && typeof doc.documentElement.setAttribute === 'function') {
        doc.documentElement.setAttribute('data-tag-ac-reduced-motion', reduced ? 'reduce' : 'no-preference');
      }
      return reduced;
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
      sync: sync,
      isReduced: function () {
        return isReducedMotionPreferred({ window: win, document: doc });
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
    isReducedMotionPreferred: isReducedMotionPreferred,
    settleAnimatedElement: settleAnimatedElement,
    init: init,
    destroy: destroy
  };
});

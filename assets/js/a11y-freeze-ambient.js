(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeA11yFreezeAmbient = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'av_a11y_freeze_ambient';
  var FREEZE_CLASS = 'a11y-freeze-ambient';

  function createFreezeAmbientController(opts) {
    var options = opts || {};
    var storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var win = options.window !== undefined ? options.window : (typeof window !== 'undefined' ? window : null);
    var doc = options.document !== undefined ? options.document : (typeof document !== 'undefined' ? document : null);
    var rootEl = options.rootEl || (doc ? doc.documentElement : null);
    var subscribers = new Set();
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

    function writeSaved(val) {
      try {
        if (storage && typeof storage.setItem === 'function') {
          storage.setItem(STORAGE_KEY, val ? 'true' : 'false');
        }
      } catch (_) {
        // Ignore storage errors
      }
    }

    var frozen = readInitial();

    function notify() {
      var animate = !frozen;
      subscribers.forEach(function (fn) {
        try {
          fn({ frozen: frozen, shouldAnimate: animate });
        } catch (_) {
          // Isolate subscriber errors
        }
      });
    }

    function apply() {
      if (rootEl && rootEl.classList) {
        rootEl.classList.toggle(FREEZE_CLASS, frozen);
      }
      if (btnEl) {
        btnEl.classList.toggle('is-active', frozen);
        btnEl.setAttribute('aria-pressed', frozen ? 'true' : 'false');
        btnEl.setAttribute('aria-label', frozen ? 'Resume ambient hub motion' : 'Freeze ambient hub motion');
        btnEl.textContent = frozen ? 'Ambient Motion: Frozen' : 'Ambient Motion: Active';
      }
    }

    function setFrozen(next) {
      frozen = Boolean(next);
      writeSaved(frozen);
      apply();
      notify();
      return frozen;
    }

    function toggle() {
      return setFrozen(!frozen);
    }

    function subscribe(fn) {
      if (typeof fn === 'function') subscribers.add(fn);
      return function () { subscribers.delete(fn); };
    }

    if (doc && doc.createElement) {
      btnEl = doc.createElement('button');
      btnEl.type = 'button';
      btnEl.className = 'afa-toggle';
      btnEl.addEventListener('click', toggle);
      var host = options.container || (doc.body ? doc.body : null);
      if (host && host.appendChild) host.appendChild(btnEl);
    }

    apply();

    return {
      isFrozen: function () { return frozen; },
      shouldAnimateAmbient: function () { return !frozen; },
      setFrozen: setFrozen,
      toggle: toggle,
      subscribe: subscribe,
      destroy: function () {
        subscribers.clear();
        if (rootEl && rootEl.classList) {
          rootEl.classList.remove(FREEZE_CLASS);
        }
        if (btnEl && btnEl.parentNode) {
          btnEl.parentNode.removeChild(btnEl);
        }
        btnEl = null;
      }
    };
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    createFreezeAmbientController();
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    FREEZE_CLASS: FREEZE_CLASS,
    createFreezeAmbientController: createFreezeAmbientController
  };
});

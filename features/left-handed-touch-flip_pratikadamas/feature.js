(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLeftHandedTouchFlip = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'av_a11y_left_handed_touch';
  var FLIP_CLASS = 'av-touch-left-handed';

  function createLeftHandedFlipController(opts) {
    var options = opts || {};
    var storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var doc = options.document !== undefined ? options.document : (typeof document !== 'undefined' ? document : null);
    var targetEl = options.targetEl || (doc ? doc.documentElement : null);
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

    var leftHanded = readSaved();

    function apply() {
      if (targetEl && targetEl.classList) {
        targetEl.classList.toggle(FLIP_CLASS, leftHanded);
      }
      if (btnEl) {
        btnEl.classList.toggle('is-active', leftHanded);
        btnEl.setAttribute('aria-pressed', leftHanded ? 'true' : 'false');
        btnEl.setAttribute('aria-label', leftHanded ? 'Switch touch controls to right-handed layout' : 'Switch touch controls to left-handed layout');
        btnEl.textContent = leftHanded ? 'Touch Layout: Left-Handed' : 'Touch Layout: Right-Handed';
      }
    }

    function setLeftHanded(next) {
      leftHanded = Boolean(next);
      writeSaved(leftHanded);
      apply();
      if (typeof options.onChange === 'function') {
        options.onChange(leftHanded);
      }
      return leftHanded;
    }

    function toggle() {
      return setLeftHanded(!leftHanded);
    }

    if (doc && doc.createElement) {
      btnEl = doc.createElement('button');
      btnEl.type = 'button';
      btnEl.className = 'lhf-toggle';
      btnEl.addEventListener('click', toggle);
      var host = options.container || (doc.body ? doc.body : null);
      if (host && host.appendChild) host.appendChild(btnEl);
    }

    apply();

    return {
      isLeftHanded: function () { return leftHanded; },
      setLeftHanded: setLeftHanded,
      toggle: toggle,
      destroy: function () {
        if (targetEl && targetEl.classList) {
          targetEl.classList.remove(FLIP_CLASS);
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
    FLIP_CLASS: FLIP_CLASS,
    createLeftHandedFlipController: createLeftHandedFlipController
  };
});

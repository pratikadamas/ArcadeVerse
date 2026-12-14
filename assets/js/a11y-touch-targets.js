(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3037 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'a11y-touch-targets';
  var STORAGE_KEY = 'arcadeverse_touch_targets_44px';
  var BODY_CLASS = 'a11y-touch-targets';
  var MIN_TARGET_PX = 44;

  function auditHitTarget(widthPx, heightPx) {
    var w = Number(widthPx) || 0;
    var h = Number(heightPx) || 0;
    return { compliant: w >= MIN_TARGET_PX && h >= MIN_TARGET_PX, width: w, height: h };
  }

  function createTouchTargetToggle(options) {
    var opts = options || {};
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);
    var storage = opts.storage !== undefined ? opts.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var enabled = false;

    function sync(val) {
      enabled = Boolean(val);
      if (doc && doc.body && doc.body.classList) {
        if (enabled) doc.body.classList.add(BODY_CLASS);
        else doc.body.classList.remove(BODY_CLASS);
      }
      if (storage && typeof storage.setItem === 'function') {
        try { storage.setItem(STORAGE_KEY, enabled ? 'true' : 'false'); } catch (_) {}
      }
      return enabled;
    }

    function init() {
      var saved = false;
      if (storage && typeof storage.getItem === 'function') {
        try { saved = storage.getItem(STORAGE_KEY) === 'true'; } catch (_) {}
      }
      return sync(saved);
    }

    return {
      enable: function () { return sync(true); },
      disable: function () { return sync(false); },
      toggle: function () { return sync(!enabled); },
      isEnabled: function () { return enabled; },
      init: init
    };
  }

  return {
    FEATURE_ID: FEATURE_ID,
    STORAGE_KEY: STORAGE_KEY,
    BODY_CLASS: BODY_CLASS,
    MIN_TARGET_PX: MIN_TARGET_PX,
    auditHitTarget: auditHitTarget,
    createTouchTargetToggle: createTouchTargetToggle
  };
}));

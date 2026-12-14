(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3036 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'a11y-text-spacing';
  var STORAGE_KEY = 'arcadeverse_wcag_text_spacing';
  var BODY_CLASS = 'a11y-text-spacing';

  var PRESETS = {
    default: { lineHeight: 1.4, letterSpacingEm: 0, wordSpacingEm: 0 },
    wcag1412: { lineHeight: 1.5, letterSpacingEm: 0.12, wordSpacingEm: 0.16 }
  };

  function buildSpacingTokens(enabled) {
    return enabled ? PRESETS.wcag1412 : PRESETS.default;
  }

  function createTextSpacingController(options) {
    var opts = options || {};
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);
    var storage = opts.storage !== undefined ? opts.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var enabled = false;

    function apply(val) {
      enabled = Boolean(val);
      if (doc && doc.body && doc.body.classList) {
        if (enabled) doc.body.classList.add(BODY_CLASS);
        else doc.body.classList.remove(BODY_CLASS);
      }
      if (storage && typeof storage.setItem === 'function') {
        try { storage.setItem(STORAGE_KEY, enabled ? 'true' : 'false'); } catch (_) {}
      }
      return buildSpacingTokens(enabled);
    }

    function init() {
      var saved = false;
      if (storage && typeof storage.getItem === 'function') {
        try { saved = storage.getItem(STORAGE_KEY) === 'true'; } catch (_) {}
      }
      return apply(saved);
    }

    return {
      enable: function () { return apply(true); },
      disable: function () { return apply(false); },
      toggle: function () { return apply(!enabled); },
      isEnabled: function () { return enabled; },
      init: init
    };
  }

  return {
    FEATURE_ID: FEATURE_ID,
    STORAGE_KEY: STORAGE_KEY,
    BODY_CLASS: BODY_CLASS,
    PRESETS: PRESETS,
    buildSpacingTokens: buildSpacingTokens,
    createTextSpacingController: createTextSpacingController
  };
}));

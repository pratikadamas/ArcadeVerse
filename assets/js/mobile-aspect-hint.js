(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3032 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'mobile-aspect-hint';
  var DISMISS_KEY = 'arcadeverse_aspect_hint_dismissed';

  function evaluateAspectHint(preferredOrientation, viewportW, viewportH, dismissedIds, gameId) {
    var w = Number(viewportW) || 0;
    var h = Number(viewportH) || 0;
    if (w <= 0 || h <= 0) return { show: false, reason: 'invalid-viewport' };
    if (w > 960 && h > 520) return { show: false, reason: 'desktop-viewport' };
    if (dismissedIds && gameId && dismissedIds.indexOf(gameId) !== -1) {
      return { show: false, reason: 'dismissed' };
    }
    var pref = String(preferredOrientation || 'any').toLowerCase();
    var isPortrait = h > w;
    if (pref === 'landscape' && isPortrait) {
      return { show: true, recommended: 'landscape', message: 'Rotate to landscape for optimal view.' };
    }
    if (pref === 'portrait' && !isPortrait) {
      return { show: true, recommended: 'portrait', message: 'Rotate to portrait for optimal view.' };
    }
    return { show: false, reason: 'matched' };
  }

  return {
    FEATURE_ID: FEATURE_ID,
    DISMISS_KEY: DISMISS_KEY,
    evaluateAspectHint: evaluateAspectHint
  };
}));

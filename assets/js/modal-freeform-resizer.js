(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3028 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'modal-freeform-resizer';
  var STORAGE_KEY = 'arcadeverse_modal_custom_size';

  function clampModalBounds(width, height, viewportW, viewportH, minW, minH) {
    var loW = Math.max(240, Number(minW) || 360);
    var loH = Math.max(200, Number(minH) || 280);
    var maxW = Math.max(loW, (Number(viewportW) || 1280) - 32);
    var maxH = Math.max(loH, (Number(viewportH) || 800) - 48);
    var w = Math.min(maxW, Math.max(loW, Math.round(Number(width) || loW)));
    var h = Math.min(maxH, Math.max(loH, Math.round(Number(height) || loH)));
    return { width: w, height: h };
  }

  function stepResize(current, dx, dy, viewport) {
    var vp = viewport || { width: 1280, height: 800 };
    return clampModalBounds(
      (current.width || 640) + (Number(dx) || 0),
      (current.height || 480) + (Number(dy) || 0),
      vp.width,
      vp.height
    );
  }

  function saveModalSize(storage, bounds) {
    if (!storage || typeof storage.setItem !== 'function') return false;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ width: bounds.width, height: bounds.height }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadModalSize(storage, viewport) {
    if (!storage || typeof storage.getItem !== 'function') return null;
    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return clampModalBounds(parsed.width, parsed.height, viewport && viewport.width, viewport && viewport.height);
    } catch (_) {
      return null;
    }
  }

  return {
    FEATURE_ID: FEATURE_ID,
    STORAGE_KEY: STORAGE_KEY,
    clampModalBounds: clampModalBounds,
    stepResize: stepResize,
    saveModalSize: saveModalSize,
    loadModalSize: loadModalSize
  };
}));

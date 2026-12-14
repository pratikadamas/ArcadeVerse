(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3030 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'resume-scroll-pill';
  var STORAGE_KEY = 'arcadeverse_resume_scroll_y';
  var TTL_MS = 30 * 60 * 1000;

  function saveScrollRow(storage, scrollY, nowMs) {
    if (!storage || typeof storage.setItem !== 'function') return false;
    var y = Math.max(0, Math.round(Number(scrollY) || 0));
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ scrollY: y, ts: nowMs || Date.now() }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function readScrollRow(storage, nowMs) {
    if (!storage || typeof storage.getItem !== 'function') return null;
    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.scrollY !== 'number' || parsed.scrollY < 0) return null;
      var age = (nowMs || Date.now()) - (Number(parsed.ts) || 0);
      if (age > TTL_MS || age < 0) return null;
      return parsed.scrollY;
    } catch (_) {
      return null;
    }
  }

  function shouldShowResumePill(savedY, currentY, minThreshold) {
    var threshold = Math.max(100, Number(minThreshold) || 360);
    return typeof savedY === 'number' && savedY >= threshold && (Number(currentY) || 0) < 160;
  }

  return {
    FEATURE_ID: FEATURE_ID,
    STORAGE_KEY: STORAGE_KEY,
    TTL_MS: TTL_MS,
    saveScrollRow: saveScrollRow,
    readScrollRow: readScrollRow,
    shouldShowResumePill: shouldShowResumePill
  };
}));

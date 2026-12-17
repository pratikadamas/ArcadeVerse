(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCatalogScrollMemory = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_catalog_scroll_snapshot';
  var DEFAULT_TTL_MS = 30 * 60 * 1000;

  function clampScrollY(val) {
    var num = Number(val);
    return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
  }

  function saveSnapshot(storage, snapshot, nowMs) {
    if (!storage) return false;
    var payload = {
      category: String((snapshot && snapshot.category) || ''),
      query: String((snapshot && snapshot.query) || ''),
      scrollY: clampScrollY(snapshot && snapshot.scrollY),
      savedAt: typeof nowMs === 'number' ? nowMs : Date.now()
    };
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadSnapshot(storage, nowMs, ttlMs) {
    if (!storage) return null;
    var ttl = typeof ttlMs === 'number' && ttlMs > 0 ? ttlMs : DEFAULT_TTL_MS;
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      if (now - Number(parsed.savedAt || 0) > ttl) return null;
      return {
        category: String(parsed.category || ''),
        query: String(parsed.query || ''),
        scrollY: clampScrollY(parsed.scrollY),
        savedAt: Number(parsed.savedAt || 0)
      };
    } catch (_) {
      return null;
    }
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    clampScrollY: clampScrollY,
    saveSnapshot: saveSnapshot,
    loadSnapshot: loadSnapshot
  };
}));

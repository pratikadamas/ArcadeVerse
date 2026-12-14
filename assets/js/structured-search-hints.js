(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3031 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const FEATURE_ID = 'structured-search-hints';
  const STORAGE_KEY = 'av_structured_search_hints';

  function sanitizeText(val) {
    return String(val || '').replace(/[<>"']/g, '').trim();
  }

  function clamp(num, min, max) {
    return Math.min(max, Math.max(min, Number(num) || 0));
  }

  function loadState(storage) {
    try {
      const raw = storage ? storage.getItem(STORAGE_KEY) : localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : { enabled: true };
    } catch (_) {
      return { enabled: true };
    }
  }

  function saveState(storage, patch) {
    try {
      const next = Object.assign(loadState(storage), patch);
      const serialized = JSON.stringify(next);
      if (storage) storage.setItem(STORAGE_KEY, serialized);
      else localStorage.setItem(STORAGE_KEY, serialized);
      return next;
    } catch (_) {
      return { enabled: true };
    }
  }

  function formatSummary(items) {
    const list = Array.isArray(items) ? items.filter(Boolean) : [];
    return {
      feature: FEATURE_ID,
      count: list.length,
      labels: list.map((x) => sanitizeText(x))
    };
  }

  return { FEATURE_ID, STORAGE_KEY, sanitizeText, clamp, loadState, saveState, formatSummary };
}));
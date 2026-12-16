/**
 * ArcadeVerse - Since-Last-Visit New Additions Counter Pill & Seen Count Tracker (#3437)
 * Compares the games registry length with `arcadeverse_last_seen_count` and shows
 * a subtle dismissible pill when new games arrived. Pure Vanilla JS, UMD export.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ArcadeLastVisitNewBadge = factory(root);
  }
}(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_last_seen_count';

  function getStorage(storage) {
    if (storage !== undefined) return storage;
    try {
      return root && root.localStorage ? root.localStorage : null;
    } catch (e) {
      return null;
    }
  }

  /** Parses a stored count into a non-negative integer, or null when invalid. */
  function parseSeenCount(raw) {
    if (typeof raw === 'string') {
      if (raw.trim() === '') return null;
      raw = Number(raw);
    }
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return null;
    return Math.floor(raw);
  }

  function normalizeLength(length) {
    var n = Number(length);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  function readSeenCount(storage) {
    var store = getStorage(storage);
    if (!store || typeof store.getItem !== 'function') return null;
    try {
      return parseSeenCount(store.getItem(STORAGE_KEY));
    } catch (e) {
      return null;
    }
  }

  function writeSeenCount(count, storage) {
    var store = getStorage(storage);
    var value = parseSeenCount(count);
    if (value === null) value = 0;
    if (store && typeof store.setItem === 'function') {
      try { store.setItem(STORAGE_KEY, String(value)); } catch (e) { /* storage unavailable */ }
    }
    return value;
  }

  /** True when no valid seen count exists yet (first visit). */
  function isFirstVisit(storage) {
    return readSeenCount(storage) === null;
  }

  /** Non-negative new additions. A first visit or missing baseline returns 0. */
  function computeDelta(currentLength, seenCount) {
    var seen = parseSeenCount(seenCount);
    if (seen === null) return 0;
    return Math.max(0, normalizeLength(currentLength) - seen);
  }

  function getDelta(registryLength, storage) {
    return computeDelta(registryLength, readSeenCount(storage));
  }

  /** Stores the current length as seen and returns the saved baseline. */
  function markSeen(currentLength, storage) {
    return writeSeenCount(normalizeLength(currentLength), storage);
  }

  /** First visit stores the baseline silently so later visits can compare. */
  function ensureBaseline(currentLength, storage) {
    var current = normalizeLength(currentLength);
    if (readSeenCount(storage) === null) writeSeenCount(current, storage);
    return current;
  }

  function buildPill(delta) {
    var wrap = document.createElement('div');
    wrap.className = 'lvb-wrap';
    var pill = document.createElement('div');
    pill.id = 'last-visit-new-badge';
    pill.className = 'lvb-pill';
    pill.setAttribute('role', 'status');
    pill.setAttribute('aria-live', 'polite');
    var dot = document.createElement('span');
    dot.className = 'lvb-dot';
    dot.setAttribute('aria-hidden', 'true');
    var text = document.createElement('span');
    text.className = 'lvb-text';
    text.textContent = delta === 1 ? '1 new since last visit' : delta + ' new since last visit';
    var dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'lvb-dismiss';
    dismiss.setAttribute('aria-label', 'Mark new additions as seen');
    dismiss.title = 'Mark as seen';
    dismiss.innerHTML =
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    pill.appendChild(dot);
    pill.appendChild(text);
    pill.appendChild(dismiss);
    wrap.appendChild(pill);
    return { wrap: wrap, pill: pill, dismiss: dismiss };
  }

  /** Mounts the pill when there are unseen additions. Returns a handle or null. */
  function mountLastVisitNewBadge(options) {
    if (typeof document === 'undefined') return null;
    var opts = options || {};
    var fallbackLength = root && Array.isArray(root.GAMES_REGISTRY) ? root.GAMES_REGISTRY.length : 0;
    var current = normalizeLength(opts.currentCount !== undefined ? opts.currentCount : fallbackLength);
    ensureBaseline(current, opts.storage);
    var delta = getDelta(current, opts.storage);
    var existing = document.getElementById('last-visit-new-badge');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    if (delta <= 0) return { element: null, delta: 0, destroy: function () {} };
    var anchor = opts.anchor || document.getElementById('faceted-filter-bar') || document.getElementById('games-grid');
    if (!anchor || !anchor.parentNode) return null;
    var parts = buildPill(delta);

    function onDismiss() {
      markSeen(current, opts.storage);
      if (typeof opts.onDismiss === 'function') opts.onDismiss();
      destroy();
    }
    function onKeydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onDismiss();
      }
    }
    function destroy() {
      parts.dismiss.removeEventListener('click', onDismiss);
      parts.pill.removeEventListener('keydown', onKeydown);
      if (parts.wrap.parentNode) parts.wrap.parentNode.removeChild(parts.wrap);
    }

    parts.dismiss.addEventListener('click', onDismiss);
    parts.pill.addEventListener('keydown', onKeydown);
    if (anchor.id === 'faceted-filter-bar') anchor.appendChild(parts.wrap);
    else anchor.parentNode.insertBefore(parts.wrap, anchor);
    return { element: parts.pill, delta: delta, destroy: destroy };
  }

  function autoMount() {
    if (typeof document === 'undefined' || !root || !Array.isArray(root.GAMES_REGISTRY)) return;
    mountLastVisitNewBadge();
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoMount);
    else autoMount();
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    parseSeenCount: parseSeenCount,
    readSeenCount: readSeenCount,
    writeSeenCount: writeSeenCount,
    isFirstVisit: isFirstVisit,
    computeDelta: computeDelta,
    getDelta: getDelta,
    markSeen: markSeen,
    ensureBaseline: ensureBaseline,
    mountLastVisitNewBadge: mountLastVisitNewBadge
  };
}));

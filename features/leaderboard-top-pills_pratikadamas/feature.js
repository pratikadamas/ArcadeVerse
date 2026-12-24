/**
 * ArcadeVerse - Top-N Rank Tier Filter Pills on Leaderboard Standings
 * Architectural Implementation for Issue #1639
 *
 * - Pure sliceTopContributors(entries, limit) preserving rank order and handling limit = null (All).
 * - Persists selected limit in localStorage under 'arcadeverse_lb_top_filter'.
 * - Segmented quick-filter pills (Top 10, Top 25, Top 50, All).
 * - 100% Pure Vanilla JS; zero external packages, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLeaderboardTopPills = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_lb_top_filter';
  var PRESETS = [
    { label: 'Top 10', limit: 10 },
    { label: 'Top 25', limit: 25 },
    { label: 'Top 50', limit: 50 },
    { label: 'All', limit: null }
  ];

  function normalizeLimit(limit) {
    if (limit === null || limit === undefined || limit === 'all' || limit === '') {
      return null;
    }
    var n = Number(limit);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (n === 10 || n === 25 || n === 50) return n;
    return Math.floor(n);
  }

  function sliceTopContributors(entries, limit) {
    if (!Array.isArray(entries)) return [];
    var norm = normalizeLimit(limit);
    if (norm === null) return entries.slice();
    return entries.slice(0, norm);
  }

  function getDefaultStorage() {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch (e) {
      return null;
    }
  }

  function saveTopFilter(limit, storage) {
    var store = storage || getDefaultStorage();
    if (!store || typeof store.setItem !== 'function') return false;
    try {
      var norm = normalizeLimit(limit);
      store.setItem(STORAGE_KEY, norm === null ? 'all' : String(norm));
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadTopFilter(storage) {
    var store = storage || getDefaultStorage();
    if (!store || typeof store.getItem !== 'function') return null;
    try {
      var raw = store.getItem(STORAGE_KEY);
      return normalizeLimit(raw);
    } catch (e) {
      return null;
    }
  }

  function mountTopFilterPills(container, onSelect, storage) {
    if (typeof document === 'undefined' || !container) return null;
    var activeLimit = loadTopFilter(storage);

    var group = document.createElement('div');
    group.className = 'lb-top-pills-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Filter top ranked contributors');

    var buttons = [];

    function syncActive(limit) {
      activeLimit = normalizeLimit(limit);
      for (var i = 0; i < buttons.length; i++) {
        var b = buttons[i];
        var isMatch = b._limit === activeLimit;
        b.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
        if (isMatch) b.classList.add('is-active');
        else b.classList.remove('is-active');
      }
    }

    for (var i = 0; i < PRESETS.length; i++) {
      (function (preset) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lb-top-pill';
        btn.textContent = preset.label;
        btn._limit = preset.limit;
        btn.addEventListener('click', function () {
          saveTopFilter(preset.limit, storage);
          syncActive(preset.limit);
          if (typeof onSelect === 'function') {
            onSelect(preset.limit);
          }
        });
        buttons.push(btn);
        group.appendChild(btn);
      })(PRESETS[i]);
    }

    syncActive(activeLimit);
    container.appendChild(group);

    return {
      group: group,
      getActiveLimit: function () { return activeLimit; },
      setLimit: function (lim) {
        saveTopFilter(lim, storage);
        syncActive(lim);
      }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    PRESETS: PRESETS,
    normalizeLimit: normalizeLimit,
    sliceTopContributors: sliceTopContributors,
    saveTopFilter: saveTopFilter,
    loadTopFilter: loadTopFilter,
    mountTopFilterPills: mountTopFilterPills
  };
});

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeRecentSearchPills = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'av_recent_searches';
  var MAX_ITEMS = 5;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function createHistoryStore(opts) {
    var options = opts || {};
    var storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var maxItems = options.maxItems || MAX_ITEMS;

    function load() {
      try {
        if (!storage || typeof storage.getItem !== 'function') return [];
        var raw = storage.getItem(STORAGE_KEY);
        if (!raw) return [];
        var parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(function (x) { return typeof x === 'string' && x.trim().length > 0; }).slice(0, maxItems);
      } catch (_) {
        return [];
      }
    }

    function save(list) {
      try {
        if (storage && typeof storage.setItem === 'function') {
          storage.setItem(STORAGE_KEY, JSON.stringify(list));
        }
      } catch (_) {
        // Ignore storage errors
      }
    }

    var items = load();

    function add(query) {
      var clean = typeof query === 'string' ? query.trim() : '';
      if (!clean) return items.slice();
      var lower = clean.toLowerCase();
      items = items.filter(function (q) { return q.toLowerCase() !== lower; });
      items.unshift(clean);
      if (items.length > maxItems) items = items.slice(0, maxItems);
      save(items);
      return items.slice();
    }

    function clear() {
      items = [];
      save(items);
      return [];
    }

    function getAll() {
      return items.slice();
    }

    return {
      add: add,
      clear: clear,
      getAll: getAll
    };
  }

  function renderChips(container, store, onSelect) {
    if (!container || !store) return;
    var items = store.getAll();
    if (items.length === 0) {
      container.innerHTML = '';
      return;
    }

    var html = '<div class="rsp-bar" role="region" aria-label="Recent searches">';
    items.forEach(function (q, idx) {
      html += '<button type="button" class="rsp-chip" data-idx="' + idx + '">' + escapeHtml(q) + '</button>';
    });
    html += '<button type="button" class="rsp-clear" aria-label="Clear recent searches">Clear</button></div>';
    container.innerHTML = html;

    var chips = container.querySelectorAll('.rsp-chip');
    chips.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-idx'), 10);
        var q = items[idx];
        if (q && typeof onSelect === 'function') onSelect(q);
      });
    });

    var clearBtn = container.querySelector('.rsp-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        store.clear();
        renderChips(container, store, onSelect);
      });
    }
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    MAX_ITEMS: MAX_ITEMS,
    escapeHtml: escapeHtml,
    createHistoryStore: createHistoryStore,
    renderChips: renderChips
  };
});

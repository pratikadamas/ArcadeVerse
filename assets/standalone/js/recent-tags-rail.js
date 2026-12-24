(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeRecentTagsRail = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'av_recent_tags';
  var MAX_TAGS = 6;

  function createRecentTagsStore(opts) {
    var options = opts || {};
    var storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var maxTags = options.maxTags || MAX_TAGS;

    function load() {
      try {
        if (!storage || typeof storage.getItem !== 'function') return [];
        var raw = storage.getItem(STORAGE_KEY);
        if (!raw) return [];
        var parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(function (t) { return typeof t === 'string' && t.trim().length > 0; }).slice(0, maxTags);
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

    var tags = load();

    function add(tag) {
      var clean = typeof tag === 'string' ? tag.trim() : '';
      if (!clean) return tags.slice();
      var lower = clean.toLowerCase();
      tags = tags.filter(function (t) { return t.toLowerCase() !== lower; });
      tags.unshift(clean);
      if (tags.length > maxTags) tags = tags.slice(0, maxTags);
      save(tags);
      return tags.slice();
    }

    function remove(tag) {
      var lower = typeof tag === 'string' ? tag.trim().toLowerCase() : '';
      tags = tags.filter(function (t) { return t.toLowerCase() !== lower; });
      save(tags);
      return tags.slice();
    }

    function clear() {
      tags = [];
      save(tags);
      return [];
    }

    function getAll() {
      return tags.slice();
    }

    return {
      add: add,
      remove: remove,
      clear: clear,
      getAll: getAll
    };
  }

  function renderTagsRail(container, store, onSelect) {
    if (!container || !store) return;
    var tags = store.getAll();
    container.innerHTML = '';
    if (tags.length === 0) return;

    var rail = document.createElement('div');
    rail.className = 'rtr-rail';
    rail.setAttribute('role', 'region');
    rail.setAttribute('aria-label', 'Recently used tags');

    tags.forEach(function (tag) {
      var pill = document.createElement('span');
      pill.className = 'rtr-pill';

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rtr-tag';
      btn.textContent = tag;
      btn.addEventListener('click', function () {
        store.add(tag);
        if (typeof onSelect === 'function') onSelect(tag);
        renderTagsRail(container, store, onSelect);
      });

      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'rtr-dismiss';
      closeBtn.textContent = 'x';
      closeBtn.setAttribute('aria-label', 'Remove ' + tag);
      closeBtn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        store.remove(tag);
        renderTagsRail(container, store, onSelect);
      });

      pill.appendChild(btn);
      pill.appendChild(closeBtn);
      rail.appendChild(pill);
    });

    container.appendChild(rail);
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    MAX_TAGS: MAX_TAGS,
    createRecentTagsStore: createRecentTagsStore,
    renderTagsRail: renderTagsRail
  };
});

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeAuthorSpotlightFilter = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function normalizeGithubHandle(raw) {
    if (typeof raw !== 'string') return '';
    var s = raw.trim();
    if (!s) return '';
    s = s.replace(/^https?:\/\/(www\.)?github\.com\//i, '');
    s = s.replace(/^@+/, '');
    s = s.split('/')[0].split('?')[0].split('#')[0].trim().toLowerCase();
    return s;
  }

  function aggregateAuthors(games, limit) {
    if (!Array.isArray(games)) {
      throw new Error('games must be an array.');
    }
    var map = new Map();
    for (var i = 0; i < games.length; i++) {
      var g = games[i];
      if (!g || typeof g !== 'object') continue;
      var handle = normalizeGithubHandle(g.github || g.author || '');
      if (!handle) continue;
      if (!map.has(handle)) {
        map.set(handle, {
          handle: handle,
          displayName: String(g.author || handle),
          count: 0
        });
      }
      map.get(handle).count += 1;
    }

    var list = Array.from(map.values()).sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.handle.localeCompare(b.handle);
    });

    if (typeof limit === 'number' && limit > 0) {
      return list.slice(0, limit);
    }
    return list;
  }

  function filterGamesByAuthors(games, selectedHandles) {
    if (!Array.isArray(games)) {
      throw new Error('games must be an array.');
    }
    var selected = new Set(
      (Array.isArray(selectedHandles) ? selectedHandles : []).map(normalizeGithubHandle).filter(Boolean)
    );
    if (selected.size === 0) return games.slice();

    return games.filter(function (g) {
      if (!g || typeof g !== 'object') return false;
      var handle = normalizeGithubHandle(g.github || g.author || '');
      return selected.has(handle);
    });
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var games = Array.isArray(opts.games) ? opts.games : [];
    var limit = typeof opts.limit === 'number' ? opts.limit : 10;
    var onChange = typeof opts.onChange === 'function' ? opts.onChange : function () {};
    var selected = new Set();

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'asf-strip';
    rootEl.setAttribute('role', 'group');
    rootEl.setAttribute('aria-label', 'Filter by contributor');
    container.appendChild(rootEl);

    function render() {
      var authors = aggregateAuthors(games, limit);
      if (authors.length === 0) {
        rootEl.innerHTML = '<span class="asf-empty">No contributors found</span>';
        return;
      }
      rootEl.innerHTML = authors.map(function (a) {
        var active = selected.has(a.handle);
        return '<button type="button" class="asf-pill' + (active ? ' asf-active' : '') +
          '" data-handle="' + a.handle + '" aria-pressed="' + String(active) + '">' +
          '<span>@' + a.handle + '</span><span class="asf-count">' + a.count + '</span></button>';
      }).join('');
    }

    rootEl.addEventListener('click', function (evt) {
      var btn = evt.target.closest('.asf-pill');
      if (!btn) return;
      var handle = btn.getAttribute('data-handle');
      if (selected.has(handle)) selected.delete(handle);
      else selected.add(handle);
      var handles = Array.from(selected);
      onChange(handles, filterGamesByAuthors(games, handles));
      render();
    });

    render();

    return {
      render: render,
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    normalizeGithubHandle: normalizeGithubHandle,
    aggregateAuthors: aggregateAuthors,
    filterGamesByAuthors: filterGamesByAuthors,
    mount: mount
  };
}));

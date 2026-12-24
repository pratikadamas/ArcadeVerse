(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTokenAutocompleteEngine = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function levenshtein(a, b) {
    var m = a.length;
    var n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    var prev = new Array(n + 1);
    var curr = new Array(n + 1);
    for (var j = 0; j <= n; j++) prev[j] = j;

    for (var i = 1; i <= m; i++) {
      curr[0] = i;
      for (var k = 1; k <= n; k++) {
        var cost = a[i - 1] === b[k - 1] ? 0 : 1;
        curr[k] = Math.min(prev[k] + 1, curr[k - 1] + 1, prev[k - 1] + cost);
      }
      var tmp = prev;
      prev = curr;
      curr = tmp;
    }
    return prev[n];
  }

  function highlightMatch(token, query) {
    var rawToken = String(token);
    var q = String(query || '').trim().toLowerCase();
    if (!q) return escapeHtml(rawToken);
    var idx = rawToken.toLowerCase().indexOf(q);
    if (idx === -1) return escapeHtml(rawToken);
    var before = escapeHtml(rawToken.slice(0, idx));
    var match = escapeHtml(rawToken.slice(idx, idx + q.length));
    var after = escapeHtml(rawToken.slice(idx + q.length));
    return before + '<mark class="tae-mark">' + match + '</mark>' + after;
  }

  function suggestTokens(query, candidates, options) {
    if (typeof query !== 'string') {
      throw new Error('query must be a string.');
    }
    if (!Array.isArray(candidates)) {
      throw new Error('candidates must be an array.');
    }

    var opts = options || {};
    var limit = typeof opts.limit === 'number' && opts.limit > 0 ? opts.limit : 8;
    var maxDistance = typeof opts.maxDistance === 'number' && opts.maxDistance >= 0 ? opts.maxDistance : 2;
    var q = query.trim().toLowerCase();
    if (!q) return [];

    var scored = [];
    for (var i = 0; i < candidates.length; i++) {
      var item = candidates[i];
      var token = typeof item === 'string' ? item : (item && item.token ? String(item.token) : '');
      var type = typeof item === 'object' && item && item.type ? String(item.type) : 'tag';
      if (!token) continue;

      var lower = token.toLowerCase();
      var score = Infinity;
      if (lower.startsWith(q)) {
        score = 0;
      } else if (lower.indexOf(q) !== -1) {
        score = 1;
      } else {
        var dist = levenshtein(q, lower.slice(0, Math.max(q.length, lower.length)));
        if (dist <= maxDistance) {
          score = 2 + dist;
        }
      }

      if (score < Infinity) {
        scored.push({
          token: token,
          type: type,
          score: score,
          highlightedHtml: highlightMatch(token, q)
        });
      }
    }

    scored.sort(function (a, b) {
      if (a.score !== b.score) return a.score - b.score;
      return a.token.localeCompare(b.token);
    });

    return scored.slice(0, limit);
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var candidates = Array.isArray(opts.candidates) ? opts.candidates : [];
    var onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : function () {};
    var activeIndex = -1;
    var currentResults = [];

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'tae-root';
    rootEl.innerHTML =
      '<input type="text" class="tae-input" placeholder="Search tags or @authors..." ' +
      '  role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="tae-listbox">' +
      '<ul id="tae-listbox" class="tae-list" role="listbox" hidden></ul>';

    container.appendChild(rootEl);

    var inputEl = rootEl.querySelector('.tae-input');
    var listEl = rootEl.querySelector('.tae-list');

    function renderList() {
      if (currentResults.length === 0) {
        listEl.hidden = true;
        inputEl.setAttribute('aria-expanded', 'false');
        listEl.innerHTML = '';
        return;
      }
      listEl.hidden = false;
      inputEl.setAttribute('aria-expanded', 'true');
      listEl.innerHTML = currentResults.map(function (r, idx) {
        var sel = idx === activeIndex ? 'true' : 'false';
        return '<li class="tae-item' + (idx === activeIndex ? ' tae-active' : '') +
          '" role="option" aria-selected="' + sel + '" data-idx="' + idx + '">' +
          '<span>' + r.highlightedHtml + '</span>' +
          '<span class="tae-type">' + escapeHtml(r.type) + '</span></li>';
      }).join('');
    }

    inputEl.addEventListener('input', function () {
      activeIndex = -1;
      currentResults = suggestTokens(inputEl.value, candidates, opts);
      renderList();
    });

    inputEl.addEventListener('keydown', function (evt) {
      if (currentResults.length === 0) return;
      if (evt.key === 'ArrowDown') {
        evt.preventDefault();
        activeIndex = (activeIndex + 1) % currentResults.length;
        renderList();
      } else if (evt.key === 'ArrowUp') {
        evt.preventDefault();
        activeIndex = (activeIndex - 1 + currentResults.length) % currentResults.length;
        renderList();
      } else if (evt.key === 'Enter' && activeIndex >= 0) {
        evt.preventDefault();
        var chosen = currentResults[activeIndex];
        inputEl.value = chosen.token;
        currentResults = [];
        renderList();
        onSelect(chosen);
      } else if (evt.key === 'Escape') {
        currentResults = [];
        renderList();
      }
    });

    listEl.addEventListener('click', function (evt) {
      var li = evt.target.closest('.tae-item');
      if (!li) return;
      var chosen = currentResults[parseInt(li.getAttribute('data-idx'), 10)];
      if (!chosen) return;
      inputEl.value = chosen.token;
      currentResults = [];
      renderList();
      onSelect(chosen);
    });

    return {
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    escapeHtml: escapeHtml,
    levenshtein: levenshtein,
    highlightMatch: highlightMatch,
    suggestTokens: suggestTokens,
    mount: mount
  };
}));

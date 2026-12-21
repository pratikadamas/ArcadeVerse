(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSearchSynonymResolver = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ALIAS_MAP = {
    music: 'Rhythm',
    beat: 'Rhythm',
    cars: 'Racing',
    drift: 'Racing',
    brain: 'Puzzle',
    logic: 'Puzzle',
    sim: 'Simulation',
    physics: 'Physics',
    retro: 'Arcade',
    classic: 'Arcade',
    tactics: 'Strategy'
  };

  function normalizeQuery(query) {
    if (typeof query !== 'string') return '';
    return query.trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function resolveQuery(query) {
    var normalized = normalizeQuery(query);
    if (!normalized) {
      return {
        original: typeof query === 'string' ? query : '',
        normalized: '',
        tokens: [],
        expandedTerms: [],
        matchedAliases: []
      };
    }

    var tokens = normalized.split(' ');
    var expandedSet = new Set();
    var matchedAliases = [];

    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      if (Object.prototype.hasOwnProperty.call(ALIAS_MAP, tok)) {
        var target = ALIAS_MAP[tok];
        if (!expandedSet.has(target)) {
          expandedSet.add(target);
          matchedAliases.push({ alias: tok, genre: target });
        }
      } else {
        expandedSet.add(tok);
      }
    }

    return {
      original: query,
      normalized: normalized,
      tokens: tokens,
      expandedTerms: Array.from(expandedSet),
      matchedAliases: matchedAliases
    };
  }

  function renderAliasPills(container, query, onSelect) {
    if (!container) return null;
    var res = resolveQuery(query);
    container.innerHTML = '';
    if (res.matchedAliases.length === 0) return res;

    var bar = document.createElement('div');
    bar.className = 'ssr-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Genre alias suggestions');

    var label = document.createElement('span');
    label.className = 'ssr-label';
    label.textContent = 'Matched genres:';
    bar.appendChild(label);

    res.matchedAliases.forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ssr-pill';
      btn.textContent = item.genre;
      btn.setAttribute('aria-label', 'Filter by ' + item.genre);
      btn.addEventListener('click', function () {
        if (typeof onSelect === 'function') onSelect(item.genre);
      });
      bar.appendChild(btn);
    });

    container.appendChild(bar);
    return res;
  }

  return {
    ALIAS_MAP: ALIAS_MAP,
    normalizeQuery: normalizeQuery,
    resolveQuery: resolveQuery,
    renderAliasPills: renderAliasPills
  };
});

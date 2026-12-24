(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeAuthorPortfolioFilter = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function normalizeHandle(game) {
    if (!game) return 'unknown';
    var raw = game.github || game.author || 'unknown';
    return String(raw).trim().toLowerCase() || 'unknown';
  }

  function buildAuthorIndex(registry) {
    var index = {};
    if (!Array.isArray(registry)) return index;

    for (var i = 0; i < registry.length; i++) {
      var g = registry[i];
      if (!g) continue;
      var handle = normalizeHandle(g);
      if (!index[handle]) {
        index[handle] = {
          handle: handle,
          displayName: g.author || g.github || 'Unknown',
          totalGames: 0,
          categories: {},
          topTitle: null,
          games: []
        };
      }
      var entry = index[handle];
      entry.totalGames += 1;
      entry.games.push(g);

      var cat = (g.category || 'Other').toString().trim() || 'Other';
      entry.categories[cat] = (entry.categories[cat] || 0) + 1;

      if (!entry.topTitle || (g.featured && !entry.topFeatured)) {
        entry.topTitle = g.title || 'Untitled';
        entry.topFeatured = Boolean(g.featured);
      }
    }

    return index;
  }

  function getAuthorSummary(registry, handle) {
    if (!handle) return null;
    var key = String(handle).trim().toLowerCase();
    var index = buildAuthorIndex(registry);
    return index[key] || null;
  }

  function renderAuthorPopover(container, summary, onFilterByAuthor) {
    if (!container || !summary) return null;
    container.innerHTML = '';

    var card = document.createElement('div');
    card.className = 'apf-popover';
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', 'Author portfolio summary');

    var catText = Object.keys(summary.categories)
      .sort()
      .map(function (c) { return c + ': ' + summary.categories[c]; })
      .join(' | ');

    card.innerHTML =
      '<div class="apf-head">' +
      '  <strong class="apf-name"></strong>' +
      '  <span class="apf-count">' + summary.totalGames + ' games</span>' +
      '</div>' +
      '<div class="apf-cats"></div>' +
      '<div class="apf-top">Top title: <span class="apf-top-title"></span></div>' +
      '<button type="button" class="apf-filter-btn">Filter by Author</button>';

    card.querySelector('.apf-name').textContent = summary.displayName;
    card.querySelector('.apf-cats').textContent = catText;
    card.querySelector('.apf-top-title').textContent = summary.topTitle || 'N/A';

    card.querySelector('.apf-filter-btn').addEventListener('click', function () {
      if (typeof onFilterByAuthor === 'function') onFilterByAuthor(summary.handle);
    });

    container.appendChild(card);
    return card;
  }

  return {
    normalizeHandle: normalizeHandle,
    buildAuthorIndex: buildAuthorIndex,
    getAuthorSummary: getAuthorSummary,
    renderAuthorPopover: renderAuthorPopover
  };
});

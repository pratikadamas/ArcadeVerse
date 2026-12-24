(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGenreCoverageMeter = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PLAY_KEY_PREFIX = 'arcadeverse_game_plays_';

  function isGamePlayed(game, storage) {
    if (!game || !storage || typeof storage.getItem !== 'function') return false;
    var key = game.id || game.slug || (game.title ? game.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') : '');
    if (!key) return false;
    try {
      var raw = storage.getItem(PLAY_KEY_PREFIX + key);
      var count = parseInt(raw, 10);
      return Number.isFinite(count) && count > 0;
    } catch (_) {
      return false;
    }
  }

  function computeGenreCoverage(games, storage) {
    if (!Array.isArray(games) || games.length === 0) return [];
    var store = storage !== undefined ? storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var groups = {};

    for (var i = 0; i < games.length; i++) {
      var g = games[i];
      if (!g) continue;
      var cat = (g.category || 'Other').toString().trim() || 'Other';
      if (!groups[cat]) groups[cat] = { category: cat, played: 0, total: 0, percent: 0 };
      groups[cat].total += 1;
      if (isGamePlayed(g, store)) {
        groups[cat].played += 1;
      }
    }

    var list = Object.keys(groups).map(function (k) {
      var item = groups[k];
      item.percent = item.total > 0 ? Math.max(0, Math.min(100, Math.round((item.played / item.total) * 100))) : 0;
      return item;
    });

    list.sort(function (a, b) {
      if (b.percent !== a.percent) return b.percent - a.percent;
      if (b.total !== a.total) return b.total - a.total;
      return a.category.localeCompare(b.category);
    });

    return list;
  }

  function renderCoverageMeter(container, games, storage, onSelectCategory) {
    if (!container) return [];
    var items = computeGenreCoverage(games, storage);
    container.innerHTML = '';
    if (items.length === 0) return items;

    var wrap = document.createElement('div');
    wrap.className = 'gcm-wrap';
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Genre played coverage');

    items.forEach(function (item) {
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'gcm-row';
      row.setAttribute('aria-label', item.category + ': ' + item.played + ' of ' + item.total + ' played (' + item.percent + '%)');
      row.innerHTML =
        '<span class="gcm-name">' + item.category + '</span>' +
        '<span class="gcm-track" role="progressbar" aria-valuenow="' + item.percent + '" aria-valuemin="0" aria-valuemax="100">' +
        '  <span class="gcm-fill" style="width:' + item.percent + '%"></span>' +
        '</span>' +
        '<span class="gcm-pct">' + item.percent + '%</span>';
      row.addEventListener('click', function () {
        if (typeof onSelectCategory === 'function') onSelectCategory(item.category);
      });
      wrap.appendChild(row);
    });

    container.appendChild(wrap);
    return items;
  }

  return {
    PLAY_KEY_PREFIX: PLAY_KEY_PREFIX,
    computeGenreCoverage: computeGenreCoverage,
    renderCoverageMeter: renderCoverageMeter
  };
});

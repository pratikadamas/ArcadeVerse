(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCategoryStatsBar = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CATEGORY_COLORS = {
    arcade: '#38bdf8',
    puzzle: '#a855f7',
    physics: '#f59e0b',
    strategy: '#10b981',
    rhythm: '#ec4899',
    action: '#ef4444'
  };

  function computeCategoryStats(games) {
    if (!Array.isArray(games) || games.length === 0) {
      return { total: 0, categories: [] };
    }

    var counts = {};
    for (var i = 0; i < games.length; i++) {
      var g = games[i];
      if (!g) continue;
      var raw = (g.category || 'other').toString().trim().toLowerCase() || 'other';
      counts[raw] = (counts[raw] || 0) + 1;
    }

    var keys = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    var total = keys.reduce(function (acc, k) { return acc + counts[k]; }, 0);
    if (total === 0) return { total: 0, categories: [] };

    var items = keys.map(function (k) {
      var exact = (counts[k] / total) * 100;
      return {
        category: k,
        count: counts[k],
        exactPercent: exact,
        percent: Math.floor(exact),
        color: CATEGORY_COLORS[k] || '#64748b'
      };
    });

    var floorSum = items.reduce(function (acc, it) { return acc + it.percent; }, 0);
    var remainder = 100 - floorSum;
    items
      .slice()
      .sort(function (a, b) { return (b.exactPercent - b.percent) - (a.exactPercent - a.percent); })
      .slice(0, remainder)
      .forEach(function (it) { it.percent += 1; });

    return { total: total, categories: items };
  }

  function renderStatsBar(container, games, onSelectCategory) {
    if (!container) return null;
    var stats = computeCategoryStats(games);
    if (stats.total === 0) {
      container.innerHTML = '';
      return stats;
    }

    var bar = document.createElement('div');
    bar.className = 'csb-wrapper';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Category distribution');

    var track = document.createElement('div');
    track.className = 'csb-track';

    var legend = document.createElement('div');
    legend.className = 'csb-legend';

    stats.categories.forEach(function (item) {
      var seg = document.createElement('button');
      seg.type = 'button';
      seg.className = 'csb-segment';
      seg.style.width = item.exactPercent.toFixed(2) + '%';
      seg.style.backgroundColor = item.color;
      seg.title = item.category + ': ' + item.count + ' games (' + item.percent + '%)';
      seg.setAttribute('aria-label', seg.title);
      seg.addEventListener('click', function () {
        if (typeof onSelectCategory === 'function') {
          onSelectCategory(item.category);
        } else if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
          window.dispatchEvent(new CustomEvent('av:filter-category', { detail: { category: item.category } }));
        }
      });
      track.appendChild(seg);

      var chip = document.createElement('span');
      chip.className = 'csb-chip';
      chip.innerHTML = '<i style="background:' + item.color + '"></i>' + item.category + ' (' + item.count + ')';
      legend.appendChild(chip);
    });

    bar.appendChild(track);
    bar.appendChild(legend);
    container.innerHTML = '';
    container.appendChild(bar);
    return stats;
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      var grid = document.querySelector('#games-grid, .games-grid');
      if (grid && Array.isArray(window.GAMES_REGISTRY)) {
        var host = document.createElement('div');
        grid.parentNode.insertBefore(host, grid);
        renderStatsBar(host, window.GAMES_REGISTRY);
      }
    });
  }

  return {
    computeCategoryStats: computeCategoryStats,
    renderStatsBar: renderStatsBar
  };
});

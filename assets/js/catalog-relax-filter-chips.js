(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCatalogRelaxFilterChips = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function matchesFilters(game, filters) {
    if (!game || !filters) return true;
    if (filters.category && game.category !== filters.category) return false;
    if (filters.difficulty && game.difficulty !== filters.difficulty) return false;
    if (filters.tag && (!Array.isArray(game.tags) || game.tags.indexOf(filters.tag) === -1)) return false;
    return true;
  }

  function analyzeRelaxationOptions(games, activeFilters) {
    if (!Array.isArray(games) || !activeFilters) return [];
    var keys = Object.keys(activeFilters).filter(function (k) {
      return activeFilters[k] !== undefined && activeFilters[k] !== null && activeFilters[k] !== '';
    });
    if (keys.length === 0) return [];

    var options = [];
    keys.forEach(function (key) {
      var relaxed = Object.assign({}, activeFilters);
      delete relaxed[key];
      var unlockedCount = games.filter(function (g) {
        return matchesFilters(g, relaxed);
      }).length;
      if (unlockedCount > 0) {
        options.push({
          key: key,
          value: activeFilters[key],
          unlockedCount: unlockedCount,
          label: 'Remove ' + activeFilters[key] + ' (+' + unlockedCount + ' games)'
        });
      }
    });

    return options.sort(function (a, b) {
      return b.unlockedCount - a.unlockedCount;
    });
  }

  return {
    matchesFilters: matchesFilters,
    analyzeRelaxationOptions: analyzeRelaxationOptions
  };
}));

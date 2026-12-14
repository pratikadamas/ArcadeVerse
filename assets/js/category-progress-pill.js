(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3040 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'category-progress-pill';

  function computeCategoryProgress(catalog, playedIds, category) {
    var list = Array.isArray(catalog) ? catalog : [];
    var playedSet = playedIds instanceof Set ? playedIds : new Set(Array.isArray(playedIds) ? playedIds : []);
    var catNorm = String(category || 'all').trim().toLowerCase();

    var subset = (!catNorm || catNorm === 'all')
      ? list
      : list.filter(function (g) { return String((g && g.category) || '').trim().toLowerCase() === catNorm; });

    var total = subset.length;
    var played = 0;
    for (var i = 0; i < subset.length; i++) {
      if (subset[i] && playedSet.has(subset[i].id)) played++;
    }
    var percent = total > 0 ? Math.round((played / total) * 100) : 0;
    return {
      category: category || 'All',
      played: played,
      total: total,
      percent: percent,
      label: 'Played ' + played + ' / ' + total + ' Games'
    };
  }

  return {
    FEATURE_ID: FEATURE_ID,
    computeCategoryProgress: computeCategoryProgress
  };
}));

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3039 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'similar-games-strip';

  function normSet(arr) {
    var out = new Set();
    if (!Array.isArray(arr)) return out;
    for (var i = 0; i < arr.length; i++) {
      var v = String(arr[i] || '').trim().toLowerCase();
      if (v) out.add(v);
    }
    return out;
  }

  function scoreSimilarity(target, candidate) {
    if (!target || !candidate) return 0;
    var score = 0;
    if (String(target.category || '').toLowerCase() === String(candidate.category || '').toLowerCase()) {
      score += 2;
    }
    var a = normSet(target.tags);
    var b = normSet(candidate.tags);
    var inter = 0;
    a.forEach(function (t) { if (b.has(t)) inter++; });
    var uni = a.size + b.size - inter;
    if (uni > 0) score += (inter / uni) * 3;
    return Number(score.toFixed(4));
  }

  function getSimilarGames(target, catalog, limit) {
    if (!target || !Array.isArray(catalog)) return [];
    var cap = Math.max(1, Number(limit) || 4);
    var targetId = String(target.id || '');
    return catalog
      .filter(function (g) { return g && String(g.id || '') !== targetId; })
      .map(function (g) { return { game: g, score: scoreSimilarity(target, g) }; })
      .filter(function (item) { return item.score > 0; })
      .sort(function (x, y) {
        if (y.score !== x.score) return y.score - x.score;
        return String(x.game.title || '').localeCompare(String(y.game.title || ''));
      })
      .slice(0, cap)
      .map(function (item) { return item.game; });
  }

  return {
    FEATURE_ID: FEATURE_ID,
    scoreSimilarity: scoreSimilarity,
    getSimilarGames: getSimilarGames
  };
}));

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCatalogPlayFrequencySort = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PLAY_PREFIX = 'arcadeverse_game_plays_';

  function readPlayCount(storage, gameId) {
    if (!storage || !gameId) return 0;
    try {
      var raw = storage.getItem(PLAY_PREFIX + String(gameId));
      var num = Number(raw);
      return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
    } catch (_) {
      return 0;
    }
  }

  function sortByPlayFrequency(games, mode, storage) {
    if (!Array.isArray(games)) return [];
    var dir = mode === 'least-played' ? 1 : -1;
    return games
      .map(function (g, idx) {
        return { item: g, idx: idx, count: readPlayCount(storage, g && g.id) };
      })
      .sort(function (a, b) {
        if (a.count !== b.count) return (a.count - b.count) * dir;
        return a.idx - b.idx;
      })
      .map(function (entry) { return entry.item; });
  }

  return {
    PLAY_PREFIX: PLAY_PREFIX,
    readPlayCount: readPlayCount,
    sortByPlayFrequency: sortByPlayFrequency
  };
}));

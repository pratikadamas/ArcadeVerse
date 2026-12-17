(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCatalogReleaseEraChips = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function classifyReleaseEra(entry) {
    var raw = entry && (entry.releaseDate || entry.createdAt || entry.addedAt || entry.year);
    if (!raw) return 'Retro Classics';
    var str = String(raw).trim();
    var yearMatch = str.match(/^(\d{4})/);
    if (!yearMatch) {
      var parsed = new Date(str);
      if (Number.isNaN(parsed.getTime())) return 'Retro Classics';
      var y = parsed.getUTCFullYear();
      return y >= 2026 ? '2026' : y === 2025 ? '2025' : 'Retro Classics';
    }
    var year = Number(yearMatch[1]);
    if (year >= 2026) return '2026';
    if (year === 2025) return '2025';
    return 'Retro Classics';
  }

  function groupGamesByEra(games) {
    var counts = { 'All': 0, '2026': 0, '2025': 0, 'Retro Classics': 0 };
    if (!Array.isArray(games)) return counts;
    counts.All = games.length;
    games.forEach(function (g) {
      var era = classifyReleaseEra(g);
      counts[era] = (counts[era] || 0) + 1;
    });
    return counts;
  }

  function filterGamesByEra(games, era) {
    if (!Array.isArray(games)) return [];
    if (!era || era === 'All') return games.slice();
    return games.filter(function (g) {
      return classifyReleaseEra(g) === era;
    });
  }

  return {
    classifyReleaseEra: classifyReleaseEra,
    groupGamesByEra: groupGamesByEra,
    filterGamesByEra: filterGamesByEra
  };
}));

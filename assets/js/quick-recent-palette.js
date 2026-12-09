(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QuickRecentPalette = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function isEditableTarget(tagName) {
    const tag = String(tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function pushRecent(list, id, maxItems) {
    const cap = maxItems || 8;
    const next = [id, ...(Array.isArray(list) ? list.filter((x) => x !== id) : [])];
    return next.slice(0, cap);
  }

  function rankGames(games, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return games.slice(0, 10);
    return games
      .filter((g) => (g.title || '').toLowerCase().includes(q) || (g.category || '').toLowerCase().includes(q))
      .slice(0, 10);
  }

  return { isEditableTarget, pushRecent, rankGames };
}));

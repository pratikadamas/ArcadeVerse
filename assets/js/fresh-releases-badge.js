/**
 * Newest Releases 'Fresh This Week' Badge & Date-Sort Helper (#2630)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FreshReleasesBadge = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const MS_PER_DAY = 86400000;

  function parseDateMs(value) {
    if (!value) return NaN;
    const ms = Date.parse(String(value));
    return Number.isFinite(ms) ? ms : NaN;
  }

  function findLatestCatalogMs(registry) {
    let maxMs = -Infinity;
    for (const g of Array.isArray(registry) ? registry : []) {
      const ms = parseDateMs(g && (g.addedAt || g.date || g.releasedAt));
      if (Number.isFinite(ms) && ms > maxMs) maxMs = ms;
    }
    return Number.isFinite(maxMs) ? maxMs : NaN;
  }

  function isFreshRelease(game, referenceMs, windowDays = 7) {
    if (!Number.isFinite(referenceMs)) return false;
    const ms = parseDateMs(game && (game.addedAt || game.date || game.releasedAt));
    if (!Number.isFinite(ms)) return false;
    return referenceMs - ms <= windowDays * MS_PER_DAY && ms <= referenceMs;
  }

  function sortByNewest(registry) {
    return (Array.isArray(registry) ? registry.slice() : []).sort((a, b) => {
      const ma = parseDateMs(a && (a.addedAt || a.date || a.releasedAt));
      const mb = parseDateMs(b && (b.addedAt || b.date || b.releasedAt));
      return (Number.isFinite(mb) ? mb : 0) - (Number.isFinite(ma) ? ma : 0);
    });
  }

  function createFreshBadgeElement() {
    if (typeof document === 'undefined') return null;
    const span = document.createElement('span');
    span.className = 'frb-badge';
    span.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="12 2 15 9 22 9 16.5 14 18.5 21 12 17 5.5 21 7.5 14 2 9 9 9"/></svg> Fresh`;
    return span;
  }

  return { parseDateMs, findLatestCatalogMs, isFreshRelease, sortByNewest, createFreshBadgeElement };
}));

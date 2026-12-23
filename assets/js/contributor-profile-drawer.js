/* ============================================================================
 * ArcadeVerse — Clickable Contributor Quick-Profile Drawer
 * Pure Vanilla JS/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeContributorProfileDrawer = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function aggregateAuthorGames(registry, handle) {
    const clean = String(handle || '').replace(/^@/, '').trim().toLowerCase();
    if (!clean || !Array.isArray(registry)) {
      return { handle: clean, total: 0, categories: {}, avgRating: 0, games: [] };
    }
    const games = registry.filter((g) => {
      const a = String(g.author || '').replace(/^@/, '').trim().toLowerCase();
      return a === clean;
    });
    const categories = {};
    let ratingSum = 0;
    let ratingCount = 0;
    for (const g of games) {
      const cat = String(g.category || 'Other');
      categories[cat] = (categories[cat] || 0) + 1;
      if (Number.isFinite(Number(g.rating))) {
        ratingSum += Number(g.rating);
        ratingCount++;
      }
    }
    return {
      handle: clean,
      total: games.length,
      categories,
      avgRating: ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(2)) : 0,
      games
    };
  }

  function createDrawer(registry, options = {}) {
    let previousFocus = null;
    const onFilterAuthor = typeof options.onFilterAuthor === 'function' ? options.onFilterAuthor : () => {};

    let drawer = null;
    if (typeof document !== 'undefined') {
      drawer = document.createElement('aside');
      drawer.className = 'av-contrib-drawer';
      drawer.setAttribute('role', 'dialog');
      drawer.setAttribute('aria-modal', 'true');
      drawer.hidden = true;
      document.body.appendChild(drawer);
    }

    function open(handle) {
      if (typeof document !== 'undefined') previousFocus = document.activeElement;
      const profile = aggregateAuthorGames(registry, handle);
      if (drawer) {
        drawer.hidden = false;
        drawer.innerHTML = `
          <div class="av-contrib-head">
            <h2>@${profile.handle || 'unknown'}</h2>
            <button type="button" class="av-contrib-close" aria-label="Close">Close</button>
          </div>
          <p class="av-contrib-meta">${profile.total} games | Avg Rating: ${profile.avgRating}</p>
          <ul class="av-contrib-list">${profile.games.map((g) => `<li>${g.title}</li>`).join('') || '<li>No games found.</li>'}</ul>
          <button type="button" class="av-contrib-filter-btn">Filter Catalog by @${profile.handle}</button>
        `;
        drawer.querySelector('.av-contrib-close').addEventListener('click', close);
        drawer.querySelector('.av-contrib-filter-btn').addEventListener('click', () => {
          onFilterAuthor(profile.handle);
          close();
        });
      }
      return profile;
    }

    function close() {
      if (drawer) drawer.hidden = true;
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    }

    function onKeyDown(e) {
      if (e.key === 'Escape' && drawer && !drawer.hidden) close();
    }
    if (typeof document !== 'undefined') document.addEventListener('keydown', onKeyDown);

    return {
      open,
      close,
      destroy() {
        if (typeof document !== 'undefined') document.removeEventListener('keydown', onKeyDown);
        if (drawer) drawer.remove();
      }
    };
  }

  return { aggregateAuthorGames, createDrawer };
});


/* Issue #4358: Safe HTML Escaping Utility (XSS Defense) */
(function initEscapeHelper_4358() {
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  if (typeof window !== "undefined") {
    window.__avEscapeHtml_4358 = escapeHtml;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.__avEscapeHtml_4358 = escapeHtml;
  }
})();

/**
 * Contributor Spotlight Filter & Author Game-Count Breakdown Pill (#2626)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AuthorSpotlightPill = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function aggregateByAuthor(registry) {
    const map = new Map();
    const list = Array.isArray(registry) ? registry : [];
    for (const g of list) {
      const raw = (g && (g.github || g.author)) || 'unknown';
      const handle = String(raw).trim();
      const key = handle.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { handle, total: 0, categories: {} });
      }
      const entry = map.get(key);
      entry.total += 1;
      const cat = String((g && g.category) || 'Uncategorized');
      entry.categories[cat] = (entry.categories[cat] || 0) + 1;
    }
    return map;
  }

  function mountAuthorSpotlight(container, opts = {}) {
    if (typeof document === 'undefined' || !container) return null;
    const registry = opts.registry || (typeof window !== 'undefined' ? window.GAMES_REGISTRY : []) || [];
    const byAuthor = aggregateByAuthor(registry);
    const onReset = typeof opts.onReset === 'function' ? opts.onReset : () => {};

    function show(handle) {
      const info = byAuthor.get(String(handle || '').trim().toLowerCase());
      if (!info) {
        container.innerHTML = '';
        return;
      }
      const pills = Object.entries(info.categories)
        .map(([cat, count]) => `<span class="asp-cat">${cat}: ${count}</span>`)
        .join('');
      container.innerHTML = `
        <div class="asp-banner">
          <div class="asp-info">
            <strong>@${info.handle}</strong>
            <span>${info.total} games</span>
            <div class="asp-cats">${pills}</div>
          </div>
          <button type="button" class="asp-reset">Clear Filter</button>
        </div>
      `;
      container.querySelector('.asp-reset').addEventListener('click', () => {
        container.innerHTML = '';
        onReset();
      });
    }

    return { show, byAuthor };
  }

  return { aggregateByAuthor, mountAuthorSpotlight };
}));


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

/**
 * Empty Search State 'Suggested Top Games' Fallback Cards (#2721)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EmptyResultsSuggestions = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function levenshtein(a, b) {
    const s = String(a || '').toLowerCase();
    const t = String(b || '').toLowerCase();
    const m = s.length;
    const n = t.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = s[i - 1] === t[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return dp[m][n];
  }

  function suggestTopGames(query, registry, limit = 3) {
    const q = String(query || '').trim().toLowerCase();
    const list = Array.isArray(registry) ? registry : [];
    if (list.length === 0) return [];
    const scored = list.map((g) => {
      const title = String((g && g.title) || g.id || '');
      const low = title.toLowerCase();
      const substrBonus = q && low.includes(q) ? -100 : 0;
      const dist = q ? levenshtein(q, low) : 0;
      return { game: g, score: substrBonus + dist, title: low };
    });
    scored.sort((a, b) => a.score - b.score || a.title.localeCompare(b.title));
    return scored.slice(0, limit).map((s) => s.game);
  }

  function mountEmptyResults(container, opts = {}) {
    if (typeof document === 'undefined' || !container) return null;
    const registry = opts.registry || (typeof window !== 'undefined' ? window.GAMES_REGISTRY : []) || [];
    const onClear = typeof opts.onClear === 'function' ? opts.onClear : () => {};
    const onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : () => {};

    function show(query) {
      const suggestions = suggestTopGames(query, registry, 3);
      container.innerHTML = `
        <div class="ers-box">
          <h3>No matching games found</h3>
          <p>Did you mean one of these?</p>
          <div class="ers-cards"></div>
          <button type="button" class="ers-reset">Clear Filters</button>
        </div>
      `;
      const cardsEl = container.querySelector('.ers-cards');
      suggestions.forEach((g) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ers-card';
        btn.textContent = `${g.title || g.id} (${g.category || 'Arcade'})`;
        btn.addEventListener('click', () => onSelect(g));
        cardsEl.appendChild(btn);
      });
      container.querySelector('.ers-reset').addEventListener('click', onClear);
    }

    return { show };
  }

  return { levenshtein, suggestTopGames, mountEmptyResults };
}));

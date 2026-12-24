/**
 * Starter Recommendations Card Grid for Empty Favorites Filter State Helper
 * Deterministically picks diverse top/featured starter games when favorites are empty,
 * and cleanly dispatches favorite and launch callbacks without duplicating cards.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EmptyFavoritesStarter = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  /**
   * Deterministically picks diverse genre games from catalog.
   * @param {Array<{id: string|number, title: string, category?: string, genre?: string}>} allGames
   * @param {number} count - Target number of recommendations (default 3)
   * @returns {Array<{id: string|number, title: string, category: string}>}
   */
  function pickStarterGames(allGames, count = 3) {
    if (!Array.isArray(allGames) || allGames.length === 0) return [];
    if (allGames.length <= count) {
      return allGames.slice();
    }

    const picked = [];
    const seenGenres = new Set();
    const seenIds = new Set();

    // Pass 1: Try picking 1 game per unique genre
    for (let i = 0; i < allGames.length; i++) {
      const g = allGames[i];
      if (!g || !g.id) continue;
      const genre = (g.category || g.genre || 'Action').toLowerCase();

      if (!seenGenres.has(genre) && !seenIds.has(g.id)) {
        seenGenres.add(genre);
        seenIds.add(g.id);
        picked.push(g);
        if (picked.length >= count) break;
      }
    }

    // Pass 2: If we still need more to meet count, fill with remaining non-duplicate games
    if (picked.length < count) {
      for (let i = 0; i < allGames.length; i++) {
        const g = allGames[i];
        if (g && g.id && !seenIds.has(g.id)) {
          seenIds.add(g.id);
          picked.push(g);
          if (picked.length >= count) break;
        }
      }
    }

    return picked;
  }

  class EmptyFavoritesView {
    constructor(container, options = {}) {
      this.container = container || null;
      this.allGames = Array.isArray(options.allGames) ? options.allGames : [];
      this.favorites = Array.isArray(options.favorites) ? options.favorites : [];
      this.onStar = typeof options.onStar === 'function' ? options.onStar : null;
      this.onPlay = typeof options.onPlay === 'function' ? options.onPlay : null;
      this.element = null;
    }

    render(favoritesList, allGamesList) {
      if (Array.isArray(favoritesList)) {
        this.favorites = favoritesList;
      }
      if (Array.isArray(allGamesList)) {
        this.allGames = allGamesList;
      }

      if (!this.container) return null;

      // If user has at least 1 favorite, hide the empty state container
      if (this.favorites.length > 0) {
        if (this.element) {
          this.element.style.display = 'none';
        }
        return null;
      }

      const starters = pickStarterGames(this.allGames, 3);

      if (!this.element) {
        this.element = document.createElement('div');
        this.element.className = 'empty-favorites-container';
        this.container.appendChild(this.element);
      }

      this.element.style.display = 'flex';
      this.element.innerHTML = `
        <div class="empty-favorites-hero">
          <div class="empty-favorites-icon">&#9734;</div>
          <h3 class="empty-favorites-title">No Favorites Starred Yet</h3>
          <p class="empty-favorites-desc">
            You haven't added any arcade titles to your favorites list. Try one of these popular starter games to begin your collection:
          </p>
        </div>
        <div class="empty-favorites-grid"></div>
      `;

      const grid = this.element.querySelector('.empty-favorites-grid');

      starters.forEach(game => {
        const card = document.createElement('div');
        card.className = 'empty-starter-card';
        const genre = game.category || game.genre || 'Arcade';

        card.innerHTML = `
          <h4 class="empty-starter-title">${game.title || game.name || game.id}</h4>
          <span class="empty-starter-genre">${genre}</span>
          <div class="empty-starter-actions">
            <button type="button" class="empty-starter-btn empty-starter-btn-star">Star</button>
            <button type="button" class="empty-starter-btn empty-starter-btn-play">Play</button>
          </div>
        `;

        const btnStar = card.querySelector('.empty-starter-btn-star');
        const btnPlay = card.querySelector('.empty-starter-btn-play');

        btnStar.addEventListener('click', () => {
          if (this.onStar) this.onStar(game);
        });

        btnPlay.addEventListener('click', () => {
          if (this.onPlay) this.onPlay(game);
        });

        grid.appendChild(card);
      });

      return this.element;
    }

    destroy() {
      if (this.element && this.element.parentNode) {
        this.element.parentNode.removeChild(this.element);
      }
      this.element = null;
    }
  }

  return {
    pickStarterGames,
    EmptyFavoritesView
  };
}));


/* Issue #4359: Safe HTML Escaping Utility (XSS Defense) */
(function initEscapeHelper_4359() {
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  if (typeof window !== "undefined") {
    window.__avEscapeHtml_4359 = escapeHtml;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.__avEscapeHtml_4359 = escapeHtml;
  }
})();

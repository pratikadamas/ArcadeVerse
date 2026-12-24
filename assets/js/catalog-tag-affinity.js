(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCatalogTagAffinity = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function normalizeTags(game) {
    var set = new Set();
    if (!game) return set;
    if (Array.isArray(game.tags)) {
      for (var i = 0; i < game.tags.length; i++) {
        var t = String(game.tags[i] || '').trim().toLowerCase();
        if (t) set.add(t);
      }
    }
    return set;
  }

  function jaccardSimilarity(setA, setB) {
    if (!setA || !setB || (setA.size === 0 && setB.size === 0)) return 0;
    var inter = 0;
    setA.forEach(function (v) {
      if (setB.has(v)) inter++;
    });
    var union = setA.size + setB.size - inter;
    return union > 0 ? inter / union : 0;
  }

  function isSameGame(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    if (a.id && b.id && a.id === b.id) return true;
    if (a.slug && b.slug && a.slug === b.slug) return true;
    if (a.title && b.title && a.title.toLowerCase() === b.title.toLowerCase()) return true;
    return false;
  }

  function scoreAffinity(target, candidate, opts) {
    var options = opts || {};
    var catBoost = options.categoryBoost !== undefined ? options.categoryBoost : 0.25;
    var jacc = jaccardSimilarity(normalizeTags(target), normalizeTags(candidate));
    var sameCat = target.category && candidate.category &&
      String(target.category).toLowerCase() === String(candidate.category).toLowerCase();
    return jacc + (sameCat ? catBoost : 0);
  }

  function getRelatedGames(targetGame, registry, opts) {
    if (!targetGame || !Array.isArray(registry)) return [];
    var options = opts || {};
    var limit = options.limit || 4;

    var scored = [];
    for (var i = 0; i < registry.length; i++) {
      var cand = registry[i];
      if (!cand || isSameGame(targetGame, cand)) continue;
      scored.push({
        game: cand,
        score: scoreAffinity(targetGame, cand, options)
      });
    }

    scored.sort(function (a, b) {
      if (Math.abs(b.score - a.score) > 1e-12) return b.score - a.score;
      return String(a.game.title || '').localeCompare(String(b.game.title || ''));
    });

    return scored.slice(0, limit);
  }

  function renderRelatedCarousel(container, targetGame, registry, onSelect) {
    if (!container) return [];
    var related = getRelatedGames(targetGame, registry, { limit: 4 });
    container.innerHTML = '';
    if (related.length === 0) return related;

    var wrap = document.createElement('div');
    wrap.className = 'cta-carousel';
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Related games');

    related.forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cta-card';
      btn.innerHTML =
        '<span class="cta-title">' + (item.game.title || 'Untitled') + '</span>' +
        '<span class="cta-meta">' + (item.game.category || 'Game') + '</span>';
      btn.addEventListener('click', function () {
        if (typeof onSelect === 'function') onSelect(item.game);
      });
      wrap.appendChild(btn);
    });

    container.appendChild(wrap);
    return related;
  }

  return {
    normalizeTags: normalizeTags,
    jaccardSimilarity: jaccardSimilarity,
    scoreAffinity: scoreAffinity,
    getRelatedGames: getRelatedGames,
    renderRelatedCarousel: renderRelatedCarousel
  };
});

/**
 * ArcadeVerse - Catalog Quick Sort by Estimated Playtime + Card Tier Badge (#2864)
 *
 * Buckets every GAMES_REGISTRY entry into Quick (<3m), Standard (3-10m) or Deep (>10m),
 * exposes a deterministic comparator for the "Playtime" catalog sort, and decorates each
 * rendered game card with a tier pill. The registry is never mutated.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCatalogDurationSort = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TIERS = [
    { id: 'quick', label: 'Quick', range: '<3m', minutes: 2 },
    { id: 'standard', label: 'Standard', range: '3-10m', minutes: 6 },
    { id: 'deep', label: 'Deep', range: '>10m', minutes: 15 }
  ];
  var QUICK_MAX = 3;  // minutes below this are Quick
  var DEEP_MIN = 10;  // minutes above this are Deep
  var EXPLICIT_FIELDS = ['estimatedMinutes', 'playtimeMinutes', 'durationMinutes'];

  var DEEP_RE = /\b(adventure|rpg|story|survival|mystery|strategy|defen[sc]e|roguelike|escape|horror|sandbox|simulation|simulator|tycoon|campaign|management|exploration)\b/;
  var QUICK_RE = /\b(fast|quick|reflex|speed|endless|runner|jumper|burst|whack|typing|breakout|tetris|snake|falling|one-tap|micro)\b/;

  function gameText(game) {
    var tags = Array.isArray(game.tags) ? game.tags.join(' ') : '';
    return (String(game.title || '') + ' ' + String(game.category || '') + ' ' +
      String(game.description || '') + ' ' + tags).toLowerCase();
  }

  /**
   * Estimated playtime in minutes. An explicit numeric field on the game wins;
   * otherwise a keyword heuristic picks a representative value for its tier.
   * @param {Object} game
   * @returns {number}
   */
  function estimateMinutes(game) {
    if (!game || typeof game !== 'object') return TIERS[1].minutes;
    for (var i = 0; i < EXPLICIT_FIELDS.length; i++) {
      var n = Number(game[EXPLICIT_FIELDS[i]]);
      if (isFinite(n) && n > 0) return n;
    }
    var text = gameText(game);
    var deep = DEEP_RE.test(text);
    var quick = QUICK_RE.test(text);
    if (deep && !quick) return TIERS[2].minutes;
    if (quick && !deep) return TIERS[0].minutes;
    return TIERS[1].minutes;
  }

  /**
   * Maps a minute count to a tier: Quick (<3m), Standard (3-10m), Deep (>10m).
   * @param {number} minutes
   * @returns {{id:string,label:string,range:string,minutes:number}}
   */
  function tierForMinutes(minutes) {
    if (minutes < QUICK_MAX) return TIERS[0];
    if (minutes > DEEP_MIN) return TIERS[2];
    return TIERS[1];
  }

  function getTier(game) {
    return tierForMinutes(estimateMinutes(game));
  }

  function tierRank(tier) {
    for (var i = 0; i < TIERS.length; i++) {
      if (TIERS[i].id === tier.id) return i;
    }
    return 1;
  }

  /**
   * Comparator: shorter tier first, then fewer minutes, then title, then id,
   * so equal inputs always sort the same way.
   */
  function compareByDuration(a, b) {
    var ma = estimateMinutes(a);
    var mb = estimateMinutes(b);
    var ta = tierRank(tierForMinutes(ma));
    var tb = tierRank(tierForMinutes(mb));
    if (ta !== tb) return ta - tb;
    if (ma !== mb) return ma - mb;
    var titleA = String((a && a.title) || '');
    var titleB = String((b && b.title) || '');
    var byTitle = titleA.localeCompare(titleB);
    if (byTitle !== 0) return byTitle;
    var idA = String((a && a.id) || '');
    var idB = String((b && b.id) || '');
    return idA < idB ? -1 : idA > idB ? 1 : 0;
  }

  /**
   * Returns a new array sorted quick-play first; the input is left untouched.
   */
  function sortByDuration(games) {
    if (!Array.isArray(games)) return [];
    return games.slice().sort(compareByDuration);
  }

  /**
   * Badge descriptor for a game: tier id, label, range and an accessible name.
   */
  function formatBadge(game) {
    var tier = getTier(game);
    return {
      tier: tier.id,
      label: tier.label,
      range: tier.range,
      text: tier.label + ' ' + tier.range,
      ariaLabel: 'Estimated playtime: ' + tier.label.toLowerCase() + ', ' + tier.range.replace('<', 'under ').replace('>', 'over ').replace('m', ' minutes')
    };
  }

  /**
   * Tier counts across a catalog, for sanity checks and tests.
   */
  function countTiers(games) {
    var counts = { quick: 0, standard: 0, deep: 0 };
    (Array.isArray(games) ? games : []).forEach(function (g) { counts[getTier(g).id]++; });
    return counts;
  }

  /* ---------------- Browser integration (skipped under node) ---------------- */

  function decorateCard(card, byId) {
    if (!card || card.querySelector('.duration-tier-pill')) return;
    var game = byId[card.getAttribute('data-game-id')];
    if (!game) return;
    var badge = formatBadge(game);
    var pill = document.createElement('span');
    pill.className = 'duration-tier-pill duration-tier-' + badge.tier;
    pill.setAttribute('role', 'img');
    pill.setAttribute('aria-label', badge.ariaLabel);
    pill.title = badge.ariaLabel;
    var dot = document.createElement('span');
    dot.className = 'duration-tier-dot';
    dot.setAttribute('aria-hidden', 'true');
    var text = document.createElement('span');
    text.textContent = badge.text;
    pill.appendChild(dot);
    pill.appendChild(text);
    var row = card.querySelector('.game-card-rating-row') || card.querySelector('.game-card-body');
    if (row) row.appendChild(pill);
  }

  function init() {
    var grid = document.getElementById('games-grid');
    var registry = typeof window !== 'undefined' && window.GAMES_REGISTRY;
    if (!grid || !Array.isArray(registry) || typeof MutationObserver === 'undefined') return;
    var byId = {};
    registry.forEach(function (g) { if (g && g.id) byId[g.id] = g; });

    function scan(node) {
      if (node.nodeType !== 1) return;
      if (node.classList.contains('game-card')) decorateCard(node, byId);
      else if (node.querySelectorAll) node.querySelectorAll('.game-card').forEach(function (c) { decorateCard(c, byId); });
    }
    new MutationObserver(function (records) {
      records.forEach(function (r) { r.addedNodes.forEach(scan); });
    }).observe(grid, { childList: true, subtree: true });
    grid.querySelectorAll('.game-card').forEach(function (c) { decorateCard(c, byId); });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }

  return {
    TIERS: TIERS,
    estimateMinutes: estimateMinutes,
    tierForMinutes: tierForMinutes,
    getTier: getTier,
    compareByDuration: compareByDuration,
    compare: compareByDuration,
    sortByDuration: sortByDuration,
    formatBadge: formatBadge,
    countTiers: countTiers
  };
});

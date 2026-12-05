/**
 * ArcadeVerse - Unplayed Games Filter Toggle for Catalog Discovery
 * Architectural Implementation for Issue #1635
 *
 * - Reads local play history keys from localStorage (arcadeverse_game_plays_*).
 * - Pure filterUnplayedGames(games, playedIdsSet) predicate returning games with 0 local plays
 *   without mutating source arrays.
 * - 100% Pure Vanilla JS; zero external packages, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUnplayedFilter = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PLAY_KEY_PREFIX = 'arcadeverse_game_plays_';

  function getDefaultStorage() {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Reads played game IDs from localStorage (keys starting with arcadeverse_game_plays_).
   */
  function readPlayedGameIds(storage) {
    var store = storage !== undefined ? storage : getDefaultStorage();
    var played = new Set();
    if (!store || typeof store.length !== 'number' || typeof store.key !== 'function') {
      return played;
    }
    try {
      for (var i = 0; i < store.length; i++) {
        var key = store.key(i);
        if (typeof key === 'string' && key.indexOf(PLAY_KEY_PREFIX) === 0) {
          var rawVal = store.getItem(key);
          var count = Number(rawVal);
          if (Number.isFinite(count) && count > 0) {
            played.add(key.slice(PLAY_KEY_PREFIX.length));
          }
        }
      }
    } catch (e) {
      // Ignore storage access errors
    }
    return played;
  }

  function toPlayedSet(playedInput) {
    if (!playedInput) return new Set();
    if (playedInput instanceof Set) return playedInput;
    if (Array.isArray(playedInput)) return new Set(playedInput);
    if (typeof playedInput === 'object') {
      var set = new Set();
      var keys = Object.keys(playedInput);
      for (var i = 0; i < keys.length; i++) {
        if (Number(playedInput[keys[i]]) > 0) set.add(keys[i]);
      }
      return set;
    }
    return new Set();
  }

  /**
   * Pure predicate returning only games with 0 recorded local plays.
   */
  function filterUnplayedGames(games, playedIdsSet) {
    if (!Array.isArray(games)) return [];
    var played = toPlayedSet(playedIdsSet);
    if (played.size === 0) return games.slice();
    return games.filter(function (game) {
      if (!game || game.id === undefined || game.id === null) return false;
      return !played.has(String(game.id));
    });
  }

  function countUnplayedGames(games, playedIdsSet) {
    return filterUnplayedGames(games, playedIdsSet).length;
  }

  function mountUnplayedFilterPill(container, options) {
    if (typeof document === 'undefined' || !container) return null;
    var opts = options || {};
    var active = false;
    var games = Array.isArray(opts.games) ? opts.games : [];

    var btn = document.createElement('button');
    btn.id = 'unplayed-filter-pill';
    btn.type = 'button';
    btn.className = 'unplayed-filter-pill';
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML =
      '<span>Unplayed Only</span>' +
      '<span class="uf-count-badge" id="uf-count-badge">0</span>';

    var badgeEl = btn.querySelector('#uf-count-badge');

    function updateBadge(nextGames) {
      if (Array.isArray(nextGames)) games = nextGames;
      var played = readPlayedGameIds(opts.storage);
      var count = countUnplayedGames(games, played);
      if (badgeEl) badgeEl.textContent = String(count);
      return count;
    }

    btn.addEventListener('click', function () {
      active = !active;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (active) btn.classList.add('is-active');
      else btn.classList.remove('is-active');
      if (typeof opts.onToggle === 'function') {
        opts.onToggle(active);
      }
    });

    updateBadge(games);
    container.appendChild(btn);

    return {
      button: btn,
      isActive: function () { return active; },
      updateBadge: updateBadge
    };
  }

  return {
    PLAY_KEY_PREFIX: PLAY_KEY_PREFIX,
    readPlayedGameIds: readPlayedGameIds,
    filterUnplayedGames: filterUnplayedGames,
    countUnplayedGames: countUnplayedGames,
    mountUnplayedFilterPill: mountUnplayedFilterPill
  };
});


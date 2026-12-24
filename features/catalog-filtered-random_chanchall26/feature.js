/**
 * ArcadeVerse - Filter-Aware "Random Match" Picker (Issue #2866)
 *
 * - Picks a random game from the games currently shown in the catalog, so the
 *   active category, tag, facet, letter and search filters are all respected.
 * - Fisher-Yates shuffle plus a short in-memory history keeps the same game
 *   from coming up twice in a row (and avoids the last few picks when the
 *   filtered set is large enough).
 * - Reads the visible set by observing the catalog render calls; assets/js/app.js
 *   and assets/js/games-registry.js are not modified.
 * - 100% Vanilla JS; zero external dependencies. Nothing is persisted.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeFilteredRandom = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HISTORY_SIZE = 5;
  var BTN_ID = 'catalog-random-match-btn';

  /** In-place Fisher-Yates shuffle. Returns the same array. */
  function shuffle(list, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      if (j > i) j = i;
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function gameKey(game) {
    return game && game.id != null ? String(game.id) : null;
  }

  /**
   * Picks one game from pool, avoiding the most recent ids in history.
   * Never mutates pool or history. Returns null for an empty or invalid pool.
   * With a single game the only choice is returned (a repeat is unavoidable).
   */
  function pickNext(pool, history, rng, historySize) {
    if (!Array.isArray(pool)) return null;
    var games = pool.filter(function (g) { return gameKey(g) !== null; });
    if (games.length === 0) return null;
    if (games.length === 1) return games[0];

    var recent = Array.isArray(history) ? history : [];
    var window_ = Math.max(1, Math.min(historySize || HISTORY_SIZE, games.length - 1));
    var blocked = {};
    for (var i = recent.length - 1, taken = 0; i >= 0 && taken < window_; i--, taken++) {
      blocked[String(recent[i])] = true;
    }
    var candidates = games.filter(function (g) { return !blocked[gameKey(g)]; });
    if (candidates.length === 0) candidates = games.slice();
    return shuffle(candidates.slice(), rng)[0];
  }

  /** Stateful picker that remembers its own history. */
  function createPicker(options) {
    var opts = options || {};
    var size = opts.historySize || HISTORY_SIZE;
    var history = [];
    return {
      pick: function (pool) {
        var game = pickNext(pool, history, opts.rng, size);
        if (game) {
          history.push(gameKey(game));
          if (history.length > size * 4) history = history.slice(-size);
        }
        return game;
      },
      reset: function () { history = []; },
      getHistory: function () { return history.slice(); }
    };
  }

  /* ---------------------------- Browser wiring ---------------------------- */

  var visible = [];
  var picker = createPicker();
  var button = null;
  var countEl = null;

  function setVisible(items) {
    visible = Array.isArray(items) ? items.slice() : [];
    refreshButton();
  }

  function refreshButton() {
    if (!button) return;
    var n = visible.length;
    button.disabled = n === 0;
    button.setAttribute('aria-label',
      n === 0 ? 'Random Match unavailable: no games match the active filters'
        : 'Random Match: open a random game from the ' + n + ' shown' + (n === 1 ? '' : ' by the active filters'));
    button.title = n === 0 ? 'No games match the active filters' : 'Pick a random game from the current results';
    if (countEl) countEl.textContent = String(n);
  }

  function runPick() {
    var game = picker.pick(visible);
    if (!game) return null;
    if (typeof window.openGameModal === 'function') window.openGameModal(game, button);
    return game;
  }

  /** Wrap render entry points so we learn which games the catalog just showed. */
  function hookCatalog() {
    var vg = window.ArcadeVirtualGrid;
    if (vg && typeof vg.create === 'function' && !vg.create.__randomMatch) {
      var origCreate = vg.create;
      vg.create = function () {
        var inst = origCreate.apply(this, arguments);
        if (inst && typeof inst.init === 'function') {
          var origInit = inst.init;
          inst.init = function (container, items) {
            setVisible(items);
            return origInit.apply(this, arguments);
          };
        }
        return inst;
      };
      vg.create.__randomMatch = true;
    }
    var floor = window.ArcadeFloor;
    if (floor && typeof floor.render === 'function' && !floor.render.__randomMatch) {
      var origRender = floor.render;
      floor.render = function (container, items) {
        setVisible(items);
        return origRender.apply(this, arguments);
      };
      floor.render.__randomMatch = true;
    }
  }

  function buildButton() {
    var bar = document.getElementById('search-results-bar');
    if (!bar || document.getElementById(BTN_ID)) return;
    button = document.createElement('button');
    button.type = 'button';
    button.id = BTN_ID;
    button.className = 'catalog-random-match-btn';
    button.innerHTML =
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      '<rect x="3" y="3" width="18" height="18" rx="3"></rect>' +
      '<circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"></circle>' +
      '<circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"></circle>' +
      '<circle cx="12" cy="12" r="1.1" fill="currentColor"></circle></svg>' +
      '<span>Random Match</span><span class="catalog-random-match-count" aria-hidden="true"></span>';
    countEl = button.querySelector('.catalog-random-match-count');
    button.addEventListener('click', runPick);
    bar.appendChild(button);
    refreshButton();

    // The empty-state card replaces the grid without calling a render hook.
    var grid = document.getElementById('games-grid');
    if (grid && typeof MutationObserver === 'function') {
      new MutationObserver(function () {
        var first = grid.firstElementChild;
        if (first && first.classList.contains('catalog-empty-state') && visible.length) setVisible([]);
      }).observe(grid, { childList: true });
    }
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    hookCatalog();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', buildButton);
    } else {
      buildButton();
    }
  }

  return {
    shuffle: shuffle,
    pickNext: pickNext,
    createPicker: createPicker,
    HISTORY_SIZE: HISTORY_SIZE
  };
});

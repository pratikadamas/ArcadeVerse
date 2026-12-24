/**
 * ArcadeVerse - "Fresh Additions" quick filter toggle (#2865)
 *
 * Spotlights the newest games of the catalog behind one toggle pill with a live count.
 * - Dates are read from addedAt / releaseDate / date. The window (14 days) ends at the
 *   newest dated game in the catalog, so the result does not drift with the viewer's clock.
 * - Graceful fallback: when no game carries a usable date, the last TAIL_FALLBACK
 *   registry entries are treated as the newest batch.
 * - Pure helpers never mutate their input. 100% vanilla JS, no emojis, no libraries.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.CatalogNewBatchPill = factory(root);
  }
}(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var MS_PER_DAY = 86400000;
  var WINDOW_DAYS = 14;
  var TAIL_FALLBACK = 12;
  var active = false;
  var freshIds = null;

  function parseDateMs(value) {
    if (value === null || value === undefined || value === '') return NaN;
    if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return NaN;
    var ms = value instanceof Date ? value.getTime() : Date.parse(String(value));
    return Number.isFinite(ms) ? ms : NaN;
  }

  function gameDateMs(game) {
    if (!game || typeof game !== 'object') return NaN;
    var keys = ['addedAt', 'releaseDate', 'date'];
    for (var i = 0; i < keys.length; i++) {
      var ms = parseDateMs(game[keys[i]]);
      if (Number.isFinite(ms)) return ms;
    }
    return NaN;
  }

  /** Returns the ids of the freshest games as a new array; the input is left untouched. */
  function getFreshIds(registry, windowDays, tailSize) {
    var list = Array.isArray(registry) ? registry : [];
    var days = Number.isFinite(windowDays) && windowDays > 0 ? windowDays : WINDOW_DAYS;
    var tail = Number.isFinite(tailSize) && tailSize >= 0 ? Math.floor(tailSize) : TAIL_FALLBACK;
    var latest = -Infinity;
    var i;
    for (i = 0; i < list.length; i++) {
      var ms = gameDateMs(list[i]);
      if (Number.isFinite(ms) && ms > latest) latest = ms;
    }
    var ids = [];
    if (latest === -Infinity) {
      var from = Math.max(0, list.length - tail);
      for (i = from; i < list.length; i++) {
        if (list[i] && list[i].id !== undefined) ids.push(String(list[i].id));
      }
      return ids;
    }
    var cutoff = latest - days * MS_PER_DAY;
    for (i = 0; i < list.length; i++) {
      var t = gameDateMs(list[i]);
      if (Number.isFinite(t) && t >= cutoff && list[i].id !== undefined) ids.push(String(list[i].id));
    }
    return ids;
  }

  /** Returns a new array holding only the fresh games of the registry. */
  function filterFresh(registry, windowDays, tailSize) {
    var ids = getFreshIds(registry, windowDays, tailSize);
    var set = {};
    ids.forEach(function (id) { set[id] = true; });
    return (Array.isArray(registry) ? registry : []).filter(function (g) {
      return g && g.id !== undefined && set[String(g.id)] === true;
    });
  }

  function getIds() {
    if (!freshIds) {
      var reg = root && Array.isArray(root.GAMES_REGISTRY) ? root.GAMES_REGISTRY : [];
      freshIds = {};
      getFreshIds(reg).forEach(function (id) { freshIds[id] = true; });
    }
    return freshIds;
  }

  function isFresh(game) {
    return !!(game && game.id !== undefined && getIds()[String(game.id)] === true);
  }

  /** Used by the catalog render loop: true when the toggle is off or the game is fresh. */
  function matchesGame(game) {
    return !active || isFresh(game);
  }

  function isActive() { return active; }

  function setActive(on, silent) {
    active = !!on;
    syncUI();
    if (!silent && root && typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      root.dispatchEvent(new CustomEvent('arcadeverse:fresh-additions-changed', { detail: { active: active } }));
    }
    return active;
  }

  function markCards() {
    if (typeof document === 'undefined') return;
    var cards = document.querySelectorAll('.game-card[data-game-id]');
    var ids = getIds();
    for (var i = 0; i < cards.length; i++) {
      var on = active && ids[cards[i].getAttribute('data-game-id')] === true;
      cards[i].classList.toggle('cnb-fresh-card', on);
    }
  }

  function syncUI() {
    if (typeof document === 'undefined') return;
    var btn = document.getElementById('cnb-fresh-toggle');
    if (btn) {
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    markCards();
  }

  function render() {
    if (typeof document === 'undefined' || document.getElementById('cnb-fresh-toggle')) return;
    var anchor = document.getElementById('faceted-filter-bar') || document.getElementById('games-grid');
    if (!anchor || !anchor.parentNode) return;
    var count = Object.keys(getIds()).length;

    var wrap = document.createElement('div');
    wrap.className = 'cnb-fresh-wrap';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'cnb-fresh-toggle';
    btn.className = 'cnb-fresh-toggle';
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-describedby', 'cnb-fresh-status');
    btn.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/></svg>' +
      '<span>Fresh Additions</span><span class="cnb-fresh-count"></span>';
    btn.querySelector('.cnb-fresh-count').textContent = String(count);
    var status = document.createElement('span');
    status.id = 'cnb-fresh-status';
    status.className = 'cnb-sr-only';
    status.setAttribute('role', 'status');
    status.textContent = count + ' fresh games available';
    btn.addEventListener('click', function () {
      setActive(!active, false);
      status.textContent = active ? 'Showing ' + count + ' fresh additions' : 'Showing all games';
    });
    wrap.appendChild(btn);
    wrap.appendChild(status);
    if (anchor.id === 'faceted-filter-bar') anchor.appendChild(wrap);
    else anchor.parentNode.insertBefore(wrap, anchor);

    var grid = document.getElementById('games-grid');
    if (grid && typeof MutationObserver === 'function') {
      new MutationObserver(function () { if (active) markCards(); }).observe(grid, { childList: true, subtree: true });
    }
    var reset = document.getElementById('btn-reset-facets');
    if (reset) reset.addEventListener('click', function () { if (active) setActive(false, false); });
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
    else render();
  }

  return {
    parseDateMs: parseDateMs,
    getFreshIds: getFreshIds,
    filterFresh: filterFresh,
    isFresh: isFresh,
    matchesGame: matchesGame,
    isActive: isActive,
    setActive: setActive
  };
}));

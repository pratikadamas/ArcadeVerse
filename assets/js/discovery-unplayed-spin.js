(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDiscoveryUnplayedSpin = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PLAY_KEY_PREFIX = 'arcadeverse_game_plays_';
  var FAV_KEY = 'arcadeverse_favorites';

  function getGameId(game) {
    if (!game) return '';
    return String(game.id || game.slug || (game.title ? game.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') : ''));
  }

  function readFavorites(storage) {
    var favs = new Set();
    if (!storage || typeof storage.getItem !== 'function') return favs;
    try {
      var raw = storage.getItem(FAV_KEY);
      if (!raw) return favs;
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach(function (id) { favs.add(String(id)); });
      }
    } catch (_) {
      // Ignore malformed storage
    }
    return favs;
  }

  function isPlayed(id, storage) {
    if (!id || !storage || typeof storage.getItem !== 'function') return false;
    try {
      var count = parseInt(storage.getItem(PLAY_KEY_PREFIX + id), 10);
      return Number.isFinite(count) && count > 0;
    } catch (_) {
      return false;
    }
  }

  function seededRandom(seed) {
    var s = (seed !== undefined ? seed : Date.now()) >>> 0;
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  }

  function pickUnplayedGame(registry, opts) {
    if (!Array.isArray(registry) || registry.length === 0) return null;
    var options = opts || {};
    var storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var favs = readFavorites(storage);

    var fresh = registry.filter(function (g) {
      if (!g) return false;
      var id = getGameId(g);
      return !isPlayed(id, storage) && !favs.has(id);
    });

    var pool = fresh.length > 0 ? fresh : registry;
    var r = seededRandom(options.seed);
    var idx = Math.floor(r * pool.length);
    return {
      game: pool[idx],
      isFallback: fresh.length === 0,
      poolSize: pool.length
    };
  }

  function renderSpinButton(container, registry, onPick, opts) {
    if (!container) return null;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dus-btn';
    btn.textContent = 'Discovery Spin';
    btn.setAttribute('aria-label', 'Discovery Spin: launch an unplayed game');
    btn.addEventListener('click', function () {
      var res = pickUnplayedGame(registry, opts);
      if (res && typeof onPick === 'function') onPick(res.game, res);
    });
    container.innerHTML = '';
    container.appendChild(btn);
    return btn;
  }

  return {
    PLAY_KEY_PREFIX: PLAY_KEY_PREFIX,
    FAV_KEY: FAV_KEY,
    pickUnplayedGame: pickUnplayedGame,
    renderSpinButton: renderSpinButton
  };
});

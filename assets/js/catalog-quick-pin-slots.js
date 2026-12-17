(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCatalogQuickPinSlots = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_quick_pin_slots';
  var MAX_SLOTS = 3;

  function loadPinnedSlots(storage, validIds) {
    var ids = [];
    try {
      var raw = storage ? storage.getItem(STORAGE_KEY) : null;
      var parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) ids = parsed;
    } catch (_) {
      ids = [];
    }
    var validSet = validIds ? new Set(validIds) : null;
    var out = [];
    for (var i = 0; i < ids.length; i += 1) {
      var id = String(ids[i] || '').trim();
      if (!id) continue;
      if (validSet && !validSet.has(id)) continue;
      if (out.indexOf(id) === -1) out.push(id);
      if (out.length >= MAX_SLOTS) break;
    }
    return out;
  }

  function savePinnedSlots(storage, slots) {
    try {
      if (storage) storage.setItem(STORAGE_KEY, JSON.stringify(slots.slice(0, MAX_SLOTS)));
    } catch (_) {
      // ignore storage errors
    }
  }

  function pinGame(slots, gameId) {
    var id = String(gameId || '').trim();
    if (!id) return slots.slice(0, MAX_SLOTS);
    var next = slots.filter(function (x) { return x !== id; });
    next.unshift(id);
    return next.slice(0, MAX_SLOTS);
  }

  function unpinGame(slots, gameId) {
    var id = String(gameId || '').trim();
    return slots.filter(function (x) { return x !== id; });
  }

  function renderQuickPinShelf(container, registry, options) {
    if (!container || typeof document === 'undefined') return null;
    var opts = options || {};
    var storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var list = Array.isArray(registry) ? registry : [];
    var byId = new Map(list.map(function (g) { return [g.id, g]; }));
    var slots = loadPinnedSlots(storage, list.map(function (g) { return g.id; }));

    function draw() {
      container.innerHTML = '';
      var shelf = document.createElement('div');
      shelf.className = 'av-pin-shelf';
      slots.forEach(function (id) {
        var game = byId.get(id);
        if (!game) return;
        var card = document.createElement('div');
        card.className = 'av-pin-slot';
        var launch = document.createElement('button');
        launch.type = 'button';
        launch.className = 'av-pin-launch';
        launch.textContent = game.title || id;
        launch.addEventListener('click', function () {
          if (typeof opts.onLaunch === 'function') opts.onLaunch(game);
        });
        var rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'av-pin-remove';
        rm.setAttribute('aria-label', 'Unpin ' + (game.title || id));
        rm.textContent = 'x';
        rm.addEventListener('click', function () {
          slots = unpinGame(slots, id);
          savePinnedSlots(storage, slots);
          draw();
        });
        card.appendChild(launch);
        card.appendChild(rm);
        shelf.appendChild(card);
      });
      container.appendChild(shelf);
    }

    draw();
    return {
      pin: function (id) {
        slots = pinGame(slots, id);
        savePinnedSlots(storage, slots);
        draw();
      },
      unpin: function (id) {
        slots = unpinGame(slots, id);
        savePinnedSlots(storage, slots);
        draw();
      }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    MAX_SLOTS: MAX_SLOTS,
    loadPinnedSlots: loadPinnedSlots,
    savePinnedSlots: savePinnedSlots,
    pinGame: pinGame,
    unpinGame: unpinGame,
    renderQuickPinShelf: renderQuickPinShelf
  };
}));

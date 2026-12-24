(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCatalogCompareDrawer = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function normalizeTags(tags) {
    if (!Array.isArray(tags)) return [];
    var seen = new Set();
    var out = [];
    for (var i = 0; i < tags.length; i++) {
      var t = String(tags[i]).trim().toLowerCase();
      if (t && !seen.has(t)) {
        seen.add(t);
        out.push(t);
      }
    }
    return out;
  }

  function computeSpecDiff(gameA, gameB) {
    if (!gameA || !gameB || !gameA.id || !gameB.id) {
      throw new Error('Two valid game objects with id are required for comparison.');
    }

    var tagsA = normalizeTags(gameA.tags);
    var tagsB = normalizeTags(gameB.tags);
    var setB = new Set(tagsB);
    var setA = new Set(tagsA);

    var sharedTags = tagsA.filter(function (t) { return setB.has(t); });
    var uniqueTagsA = tagsA.filter(function (t) { return !setB.has(t); });
    var uniqueTagsB = tagsB.filter(function (t) { return !setA.has(t); });

    var playsA = Number.isFinite(gameA.playCount) ? gameA.playCount : 0;
    var playsB = Number.isFinite(gameB.playCount) ? gameB.playCount : 0;

    return {
      ids: [String(gameA.id), String(gameB.id)],
      sameCategory: String(gameA.category || '') === String(gameB.category || ''),
      sameAuthor: String(gameA.author || '').toLowerCase() === String(gameB.author || '').toLowerCase(),
      sharedTags: sharedTags,
      uniqueTagsA: uniqueTagsA,
      uniqueTagsB: uniqueTagsB,
      playCountDelta: playsA - playsB
    };
  }

  function createCompareTray() {
    var slots = [];

    function addGame(game) {
      if (!game || typeof game !== 'object' || !game.id) {
        throw new Error('Game must be an object with a non-empty id.');
      }
      var id = String(game.id);
      for (var i = 0; i < slots.length; i++) {
        if (String(slots[i].id) === id) {
          return {
            slots: slots.slice(),
            announcement: (game.title || id) + ' is already in the comparison tray.'
          };
        }
      }
      if (slots.length >= 2) {
        slots.shift();
      }
      slots.push(game);
      return {
        slots: slots.slice(),
        announcement: 'Added ' + (game.title || id) + ' to comparison (' + slots.length + '/2).'
      };
    }

    function removeGame(id) {
      var target = String(id);
      var prevLen = slots.length;
      slots = slots.filter(function (g) { return String(g.id) !== target; });
      return {
        removed: slots.length < prevLen,
        slots: slots.slice(),
        announcement: slots.length < prevLen ? 'Removed game from comparison.' : 'Game not found in comparison.'
      };
    }

    function clear() {
      slots = [];
      return {
        slots: [],
        announcement: 'Cleared comparison tray.'
      };
    }

    function getSlots() {
      return slots.slice();
    }

    function getDiff() {
      if (slots.length < 2) return null;
      return computeSpecDiff(slots[0], slots[1]);
    }

    return {
      addGame: addGame,
      removeGame: removeGame,
      clear: clear,
      getSlots: getSlots,
      getDiff: getDiff
    };
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var tray = (options && options.tray) || createCompareTray();
    var isOpen = true;

    container.innerHTML = '';
    var rootEl = document.createElement('section');
    rootEl.className = 'ccd-drawer';
    rootEl.setAttribute('role', 'region');
    rootEl.setAttribute('aria-label', 'Two-game comparison drawer');
    rootEl.innerHTML =
      '<div class="ccd-header">' +
      '  <div class="ccd-title">Game Comparison (2 Slots)</div>' +
      '  <div class="ccd-actions">' +
      '    <button type="button" class="ccd-btn" data-role="clear">Clear</button>' +
      '    <button type="button" class="ccd-btn" data-role="close" aria-label="Close comparison drawer">Close</button>' +
      '  </div>' +
      '</div>' +
      '<div class="ccd-live" aria-live="polite"></div>' +
      '<div class="ccd-grid"></div>' +
      '<div class="ccd-diff"></div>';

    container.appendChild(rootEl);

    var liveEl = rootEl.querySelector('.ccd-live');
    var gridEl = rootEl.querySelector('.ccd-grid');
    var diffEl = rootEl.querySelector('.ccd-diff');

    function render(announcement) {
      if (!isOpen) {
        rootEl.style.display = 'none';
        return;
      }
      rootEl.style.display = '';
      if (announcement) liveEl.textContent = announcement;

      var slots = tray.getSlots();
      gridEl.innerHTML = [0, 1].map(function (idx) {
        var g = slots[idx];
        if (!g) {
          return '<div class="ccd-slot ccd-empty">Empty Slot ' + (idx + 1) + '</div>';
        }
        return '<div class="ccd-slot">' +
          '<div class="ccd-slot-title">' + (g.title || g.id) + '</div>' +
          '<div class="ccd-slot-meta">Category: ' + (g.category || 'N/A') + ' | Author: ' + (g.author || 'N/A') + '</div>' +
          '<button type="button" class="ccd-btn" data-remove="' + g.id + '">Remove</button>' +
          '</div>';
      }).join('');

      var diff = tray.getDiff();
      if (diff) {
        diffEl.innerHTML =
          '<div><strong>Shared Tags:</strong> ' + (diff.sharedTags.join(', ') || 'None') + '</div>' +
          '<div><strong>Same Category:</strong> ' + (diff.sameCategory ? 'Yes' : 'No') + '</div>' +
          '<div><strong>Play Count Delta:</strong> ' + diff.playCountDelta + '</div>';
      } else {
        diffEl.innerHTML = '<div>Select 2 games to view spec diff.</div>';
      }
    }

    rootEl.addEventListener('click', function (evt) {
      var role = evt.target.getAttribute('data-role');
      if (role === 'clear') {
        var res = tray.clear();
        render(res.announcement);
      } else if (role === 'close') {
        isOpen = false;
        render('Closed comparison drawer.');
      } else if (evt.target.hasAttribute('data-remove')) {
        var rem = tray.removeGame(evt.target.getAttribute('data-remove'));
        render(rem.announcement);
      }
    });

    function onKeyDown(evt) {
      if (evt.key === 'Escape' && isOpen) {
        isOpen = false;
        render('Closed comparison drawer.');
      }
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', onKeyDown);
    }

    render('');

    return {
      render: render,
      destroy: function () {
        if (typeof window !== 'undefined') {
          window.removeEventListener('keydown', onKeyDown);
        }
        container.innerHTML = '';
      }
    };
  }

  return {
    computeSpecDiff: computeSpecDiff,
    createCompareTray: createCompareTray,
    mount: mount
  };
}));

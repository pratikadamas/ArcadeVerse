(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeModalCarouselSwitcher = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function resolveCarouselIndex(currentIndex, direction, total, wrapAround) {
    if (!Number.isInteger(total) || total < 0) {
      throw new Error('total must be a non-negative integer.');
    }
    if (total === 0) return -1;
    var curr = Number.isInteger(currentIndex) ? currentIndex : 0;
    curr = Math.max(0, Math.min(total - 1, curr));
    var step = direction < 0 ? -1 : 1;
    var next = curr + step;

    if (wrapAround) {
      return ((next % total) + total) % total;
    }
    return Math.max(0, Math.min(total - 1, next));
  }

  function normalizeGamesList(games) {
    if (!Array.isArray(games)) {
      throw new Error('games must be an array.');
    }
    return games.filter(function (g) {
      return g && typeof g === 'object' && g.id;
    }).map(function (g) {
      return {
        id: String(g.id),
        title: String(g.title || g.id),
        category: String(g.category || 'Arcade'),
        author: String(g.author || '')
      };
    });
  }

  function createCarouselState(games, initialId, options) {
    var opts = options || {};
    var wrapAround = opts.wrapAround !== false;
    var list = normalizeGamesList(games);
    var index = 0;

    if (initialId && list.length > 0) {
      var found = list.findIndex(function (g) { return g.id === String(initialId); });
      index = found >= 0 ? found : 0;
    } else if (list.length === 0) {
      index = -1;
    }

    function getCurrent() {
      if (index < 0 || index >= list.length) return null;
      return list[index];
    }

    function getSnapshot() {
      var current = getCurrent();
      return {
        index: index,
        total: list.length,
        wrapAround: wrapAround,
        current: current,
        canPrev: list.length > 1 && (wrapAround || index > 0),
        canNext: list.length > 1 && (wrapAround || index < list.length - 1),
        positionLabel: list.length > 0 ? (index + 1) + ' / ' + list.length : '0 / 0',
        announcement: current ? ('Switched to ' + current.title + ' (' + (index + 1) + ' of ' + list.length + ')') : 'No games available'
      };
    }

    function next() {
      if (list.length === 0) return getSnapshot();
      index = resolveCarouselIndex(index, 1, list.length, wrapAround);
      return getSnapshot();
    }

    function prev() {
      if (list.length === 0) return getSnapshot();
      index = resolveCarouselIndex(index, -1, list.length, wrapAround);
      return getSnapshot();
    }

    function jumpTo(idOrIndex) {
      if (list.length === 0) return getSnapshot();
      if (typeof idOrIndex === 'number' && Number.isInteger(idOrIndex)) {
        index = Math.max(0, Math.min(list.length - 1, idOrIndex));
        return getSnapshot();
      }
      var target = String(idOrIndex);
      var idx = list.findIndex(function (g) { return g.id === target; });
      if (idx >= 0) index = idx;
      return getSnapshot();
    }

    function setGames(nextGames, currentId) {
      list = normalizeGamesList(nextGames);
      if (list.length === 0) {
        index = -1;
        return getSnapshot();
      }
      if (currentId) {
        var idx = list.findIndex(function (g) { return g.id === String(currentId); });
        index = idx >= 0 ? idx : 0;
      } else {
        index = 0;
      }
      return getSnapshot();
    }

    return {
      next: next,
      prev: prev,
      jumpTo: jumpTo,
      setGames: setGames,
      getCurrent: getCurrent,
      getSnapshot: getSnapshot
    };
  }

  var activeInstance = null;

  function init(containerOrOptions, maybeOptions) {
    if (typeof document === 'undefined') {
      return null;
    }

    var container = containerOrOptions && containerOrOptions.nodeType === 1
      ? containerOrOptions
      : document.body;
    var opts = containerOrOptions && containerOrOptions.nodeType === 1
      ? (maybeOptions || {})
      : (containerOrOptions || {});

    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var signal = controller ? controller.signal : undefined;
    var onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : function () {};
    var state = createCarouselState(opts.games || [], opts.initialId, { wrapAround: opts.wrapAround !== false });

    var bar = document.createElement('nav');
    bar.className = 'mcs-bar';
    bar.setAttribute('aria-label', 'Game modal quick-switcher');
    bar.innerHTML =
      '<button type="button" class="mcs-btn" data-role="prev" aria-label="Previous filtered game">Prev</button>' +
      '<div class="mcs-meta">' +
      '  <span class="mcs-title"></span>' +
      '  <span class="mcs-pos"></span>' +
      '</div>' +
      '<button type="button" class="mcs-btn" data-role="next" aria-label="Next filtered game">Next</button>' +
      '<span class="mcs-live" aria-live="polite"></span>';

    container.appendChild(bar);

    var prevBtn = bar.querySelector('[data-role="prev"]');
    var nextBtn = bar.querySelector('[data-role="next"]');
    var titleEl = bar.querySelector('.mcs-title');
    var posEl = bar.querySelector('.mcs-pos');
    var liveEl = bar.querySelector('.mcs-live');

    function render(announce) {
      var snap = state.getSnapshot();
      titleEl.textContent = snap.current ? snap.current.title : 'No games';
      posEl.textContent = snap.positionLabel;
      prevBtn.disabled = !snap.canPrev;
      nextBtn.disabled = !snap.canNext;
      if (announce) {
        liveEl.textContent = snap.announcement;
      }
    }

    function handleStep(dir) {
      var snap = dir < 0 ? state.prev() : state.next();
      render(true);
      if (snap.current) {
        onSelect(snap.current, snap);
      }
    }

    var listenerOpts = signal ? { signal: signal } : false;

    bar.addEventListener('click', function (evt) {
      var btn = evt.target.closest('button');
      if (!btn || btn.disabled) return;
      var role = btn.getAttribute('data-role');
      if (role === 'prev') handleStep(-1);
      else if (role === 'next') handleStep(1);
    }, listenerOpts);

    bar.addEventListener('keydown', function (evt) {
      if (evt.key === 'ArrowLeft' || evt.key === '[') {
        evt.preventDefault();
        handleStep(-1);
      } else if (evt.key === 'ArrowRight' || evt.key === ']') {
        evt.preventDefault();
        handleStep(1);
      }
    }, listenerOpts);

    render(false);

    var instance = {
      state: state,
      render: render,
      destroy: function () {
        if (controller) {
          controller.abort();
        }
        if (bar.parentNode) {
          bar.parentNode.removeChild(bar);
        }
        if (activeInstance === instance) {
          activeInstance = null;
        }
      }
    };

    activeInstance = instance;
    return instance;
  }

  function destroy() {
    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }
  }

  return {
    resolveCarouselIndex: resolveCarouselIndex,
    createCarouselState: createCarouselState,
    init: init,
    destroy: destroy
  };
}));

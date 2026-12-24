(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeA11yGridRovingTabindex = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function isTextInput(target) {
    if (!target) return false;
    var tag = (target.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
  }

  function computeNextGridIndex(currentIndex, key, totalItems, columns) {
    if (!totalItems || totalItems <= 0) return -1;
    var cols = Math.max(1, Number(columns) || 1);
    var cur = Math.max(0, Math.min(totalItems - 1, Number(currentIndex) || 0));

    if (key === 'Home') return 0;
    if (key === 'End') return totalItems - 1;
    if (key === 'ArrowRight') return Math.min(totalItems - 1, cur + 1);
    if (key === 'ArrowLeft') return Math.max(0, cur - 1);
    if (key === 'ArrowDown') return Math.min(totalItems - 1, cur + cols);
    if (key === 'ArrowUp') return Math.max(0, cur - cols);
    return cur;
  }

  function attachGridRovingTabindex(gridEl, options) {
    if (!gridEl || typeof document === 'undefined') return null;
    var opts = options || {};
    var selector = opts.cardSelector || '.game-card';

    function getCards() {
      return Array.prototype.slice.call(gridEl.querySelectorAll(selector)).filter(function (el) {
        return !el.hidden && el.offsetParent !== null;
      });
    }

    function syncTabindex(activeIdx) {
      var cards = getCards();
      cards.forEach(function (card, idx) {
        card.setAttribute('tabindex', idx === activeIdx ? '0' : '-1');
      });
    }

    gridEl.addEventListener('keydown', function (e) {
      if (isTextInput(e.target)) return;
      var cards = getCards();
      var idx = cards.indexOf(e.target.closest ? e.target.closest(selector) : e.target);
      if (idx === -1) return;

      var cols = typeof opts.getColumns === 'function' ? opts.getColumns() : 3;
      var nextIdx = computeNextGridIndex(idx, e.key, cards.length, cols);
      if (nextIdx !== idx && cards[nextIdx]) {
        e.preventDefault();
        syncTabindex(nextIdx);
        cards[nextIdx].focus();
      }
    });

    syncTabindex(0);
    return { syncTabindex: syncTabindex };
  }

  return {
    isTextInput: isTextInput,
    computeNextGridIndex: computeNextGridIndex,
    attachGridRovingTabindex: attachGridRovingTabindex
  };
}));

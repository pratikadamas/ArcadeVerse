(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeShuffleDeckQueue = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function seededShuffle(items, seed) {
    var out = items.slice();
    var s = (seed !== undefined ? seed : 1337) >>> 0;
    function nextRand() {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 0x100000000;
    }
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(nextRand() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function createShuffleDeck(items, opts) {
    var options = opts || {};
    var baseSeed = (options.seed !== undefined ? options.seed : 42) >>> 0;
    var source = Array.isArray(items) ? items.slice() : [];
    var round = 1;
    var cursor = 0;
    var deck = seededShuffle(source, baseSeed);

    function reshuffle() {
      round += 1;
      cursor = 0;
      deck = seededShuffle(source, (baseSeed + round * 7919) >>> 0);
    }

    function next() {
      if (source.length === 0) return null;
      if (cursor >= deck.length) {
        reshuffle();
      }
      var item = deck[cursor++];
      return {
        item: item,
        remaining: deck.length - cursor,
        round: round
      };
    }

    function setItems(newItems) {
      source = Array.isArray(newItems) ? newItems.slice() : [];
      round = 1;
      cursor = 0;
      deck = seededShuffle(source, baseSeed);
    }

    return {
      next: next,
      setItems: setItems,
      remaining: function () { return Math.max(0, deck.length - cursor); },
      getRound: function () { return round; },
      getDeck: function () { return deck.slice(); }
    };
  }

  function renderDeckButton(container, deck, onPick) {
    if (!container || !deck) return null;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sdq-btn';
    btn.setAttribute('aria-label', 'Pick next random game from shuffle deck');

    function updateLabel() {
      btn.textContent = 'Shuffle Pick (' + deck.remaining() + ' left)';
    }

    btn.addEventListener('click', function () {
      var draw = deck.next();
      updateLabel();
      if (draw && typeof onPick === 'function') onPick(draw);
    });

    updateLabel();
    container.innerHTML = '';
    container.appendChild(btn);
    return btn;
  }

  return {
    seededShuffle: seededShuffle,
    createShuffleDeck: createShuffleDeck,
    renderDeckButton: renderDeckButton
  };
});

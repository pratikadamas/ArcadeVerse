(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCardSessionBadge = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function classifySessionLength(game) {
    var cat = String((game && game.category) || '').toLowerCase();
    if (cat === 'arcade' || cat === 'action' || cat === 'rhythm') return 'Quick Play (2m)';
    if (cat === 'strategy' || cat === 'simulation') return 'Deep Run (10m+)';
    return 'Standard (5m)';
  }

  function hasSavedScore(storage, gameId) {
    if (!storage || !gameId) return false;
    try {
      var val = storage.getItem('arcadeverse_highscore_' + String(gameId));
      return val !== null && val !== '' && Number(val) > 0;
    } catch (_) {
      return false;
    }
  }

  function buildSessionBadgeHtml(game, storage) {
    var duration = classifySessionLength(game);
    var saved = hasSavedScore(storage, game && game.id);
    return (
      '<div class="av-session-strip">' +
      '<span class="av-session-pill">' + escapeHtml(duration) + '</span>' +
      (saved ? '<span class="av-session-pill av-session-saved">High Score Saved</span>' : '') +
      '</div>'
    );
  }

  return {
    classifySessionLength: classifySessionLength,
    hasSavedScore: hasSavedScore,
    buildSessionBadgeHtml: buildSessionBadgeHtml
  };
}));

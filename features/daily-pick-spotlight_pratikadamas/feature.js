(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDailyPickSpotlight = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SVG_STAR = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';

  function getUtcDateKey(date) {
    var d = date instanceof Date ? date : new Date();
    var y = d.getUTCFullYear();
    var m = String(d.getUTCMonth() + 1).padStart(2, '0');
    var day = String(d.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function fnv1aHash(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  function getDailyPick(registry, date) {
    if (!Array.isArray(registry) || registry.length === 0) {
      return null;
    }
    var dateKey = getUtcDateKey(date);
    var hash = fnv1aHash(dateKey);
    var index = hash % registry.length;
    return {
      dateKey: dateKey,
      index: index,
      game: registry[index]
    };
  }

  function renderSpotlightBadge(container, registry, onSelect, date) {
    if (!container) return null;
    var pick = getDailyPick(registry, date);
    container.innerHTML = '';
    if (!pick || !pick.game) return null;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dps-badge';
    btn.setAttribute('aria-label', 'Daily Spotlight: ' + (pick.game.title || 'Game') + ' (' + pick.dateKey + ')');
    btn.innerHTML =
      '<span class="dps-icon">' + SVG_STAR + '</span>' +
      '<span class="dps-tag">Daily Spotlight</span>' +
      '<span class="dps-title"></span>' +
      '<span class="dps-date">' + pick.dateKey + '</span>';

    btn.querySelector('.dps-title').textContent = pick.game.title || 'Untitled';
    btn.addEventListener('click', function () {
      if (typeof onSelect === 'function') onSelect(pick.game, pick);
    });

    container.appendChild(btn);
    return pick;
  }

  return {
    getUtcDateKey: getUtcDateKey,
    fnv1aHash: fnv1aHash,
    getDailyPick: getDailyPick,
    renderSpotlightBadge: renderSpotlightBadge
  };
});

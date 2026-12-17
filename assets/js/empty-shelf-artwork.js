(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeEmptyShelfArtwork = factory();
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

  var COPY = {
    favorites: {
      title: 'No Favorites Saved Yet',
      subtitle: 'Star any arcade cabinet in the catalog to pin it here for instant replay.'
    },
    recent: {
      title: 'No Recent Sessions',
      subtitle: 'Launch any game from the catalog to build your recent play history.'
    },
    search: {
      title: 'No Matching Cabinets Found',
      subtitle: 'Try clearing active filters or exploring popular arcade picks.'
    }
  };

  function buildEmptyShelfHtml(shelfType, customTitle) {
    var cfg = COPY[shelfType] || COPY.search;
    var title = escapeHtml(customTitle || cfg.title);
    var subtitle = escapeHtml(cfg.subtitle);
    return (
      '<div class="av-empty-shelf">' +
      '<svg class="av-empty-svg" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">' +
      '<rect x="26" y="14" width="68" height="92" rx="8" />' +
      '<rect x="34" y="24" width="52" height="34" rx="4" />' +
      '<circle cx="48" cy="74" r="5" />' +
      '<circle cx="68" cy="74" r="3.5" />' +
      '<circle cx="78" cy="70" r="3.5" />' +
      '</svg>' +
      '<h3 class="av-empty-title">' + title + '</h3>' +
      '<p class="av-empty-sub">' + subtitle + '</p>' +
      '<button type="button" class="av-empty-cta">Explore Popular</button>' +
      '</div>'
    );
  }

  return {
    escapeHtml: escapeHtml,
    buildEmptyShelfHtml: buildEmptyShelfHtml
  };
}));

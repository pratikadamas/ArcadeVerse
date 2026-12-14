(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3029 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'docs-heading-anchors';

  function slugifyHeading(text, usedCounts) {
    var base = String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'section';
    if (!usedCounts) return base;
    var seen = usedCounts[base] || 0;
    usedCounts[base] = seen + 1;
    return seen === 0 ? base : base + '-' + (seen + 1);
  }

  function buildPermalinkUrl(baseUrl, headingId) {
    var cleanBase = String(baseUrl || '').split('#')[0];
    return cleanBase + '#' + encodeURIComponent(String(headingId || ''));
  }

  function attachAnchors(headings, doc, copyFn) {
    if (!headings || !doc) return 0;
    var counts = {};
    var attached = 0;
    for (var i = 0; i < headings.length; i++) {
      var h = headings[i];
      if (!h.id) h.id = slugifyHeading(h.textContent || '', counts);
      if (h.querySelector && h.querySelector('.av-anchor-copy-btn')) continue;
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'av-anchor-copy-btn';
      btn.setAttribute('aria-label', 'Copy section permalink');
      btn.textContent = '#';
      (function (targetId, button) {
        button.addEventListener('click', function () {
          var url = buildPermalinkUrl(typeof location !== 'undefined' ? location.href : '', targetId);
          if (typeof copyFn === 'function') copyFn(url);
        });
      })(h.id, btn);
      h.appendChild(btn);
      attached++;
    }
    return attached;
  }

  return {
    FEATURE_ID: FEATURE_ID,
    slugifyHeading: slugifyHeading,
    buildPermalinkUrl: buildPermalinkUrl,
    attachAnchors: attachAnchors
  };
}));

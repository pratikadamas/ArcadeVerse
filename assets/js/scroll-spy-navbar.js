(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3025 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'scroll-spy-navbar';

  function computeActiveSectionId(sections, scrollY, offset) {
    var threshold = (Number(scrollY) || 0) + (Number(offset) || 96);
    if (!Array.isArray(sections) || sections.length === 0) return null;
    var sorted = sections.slice().sort(function (a, b) {
      return (Number(a.top) || 0) - (Number(b.top) || 0);
    });
    var active = sorted[0].id || null;
    for (var i = 0; i < sorted.length; i++) {
      if ((Number(sorted[i].top) || 0) <= threshold) {
        active = sorted[i].id || active;
      }
    }
    return active;
  }

  function applyActiveNavState(links, activeId) {
    var updated = 0;
    if (!links) return updated;
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      var href = (link.getAttribute ? link.getAttribute('href') : link.href) || '';
      var targetId = href.charAt(0) === '#' ? href.slice(1) : (link.dataset && link.dataset.section) || '';
      var isMatch = Boolean(activeId && targetId === activeId);
      if (link.classList) link.classList.toggle('is-active', isMatch);
      if (link.setAttribute && link.removeAttribute) {
        if (isMatch) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
      if (isMatch) updated++;
    }
    return updated;
  }

  function initScrollSpy(options) {
    var opts = options || {};
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { destroy: function () {} };
    var navLinks = Array.from(doc.querySelectorAll(opts.linkSelector || 'a[href^="#"]'));
    var sectionEls = Array.from(doc.querySelectorAll(opts.sectionSelector || 'section[id]'));
    function onScroll() {
      var y = typeof window !== 'undefined' ? (window.scrollY || window.pageYOffset || 0) : 0;
      var list = sectionEls.map(function (el) {
        return { id: el.id, top: el.offsetTop || 0 };
      });
      var activeId = computeActiveSectionId(list, y, opts.offset || 100);
      applyActiveNavState(navLinks, activeId);
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }
    return {
      update: onScroll,
      destroy: function () {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
          window.removeEventListener('scroll', onScroll);
        }
      }
    };
  }

  return {
    FEATURE_ID: FEATURE_ID,
    computeActiveSectionId: computeActiveSectionId,
    applyActiveNavState: applyActiveNavState,
    initScrollSpy: initScrollSpy
  };
}));

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDocsFloatingTocReadtime = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function estimateReadingTimeMinutes(htmlOrText, wpm) {
    var rate = typeof wpm === 'number' && wpm > 0 ? wpm : 200;
    var stripped = String(htmlOrText || '')
      .replace(/<pre[\s\S]*?<\/pre>/gi, ' ')
      .replace(/<code[\s\S]*?<\/code>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .trim();
    if (!stripped) return 0;
    var words = stripped.split(/\s+/).filter(Boolean);
    return Math.max(1, Math.ceil(words.length / rate));
  }

  function extractHeadings(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    var nodes = Array.prototype.slice.call(container.querySelectorAll('h2, h3'));
    return nodes.map(function (el, idx) {
      if (!el.id) el.id = 'doc-sec-' + (idx + 1);
      return {
        id: el.id,
        text: (el.textContent || '').trim(),
        level: el.tagName.toUpperCase() === 'H3' ? 3 : 2
      };
    });
  }

  function mountFloatingToc(contentEl, mountEl) {
    if (!contentEl || !mountEl || typeof document === 'undefined') return null;
    var headings = extractHeadings(contentEl);
    var mins = estimateReadingTimeMinutes(contentEl.innerHTML, 200);

    var nav = document.createElement('nav');
    nav.className = 'av-docs-toc';
    nav.setAttribute('aria-label', 'Table of contents');

    var pill = document.createElement('div');
    pill.className = 'av-docs-readtime';
    pill.textContent = mins + ' min read';
    nav.appendChild(pill);

    var list = document.createElement('ul');
    list.className = 'av-docs-toc-list';
    headings.forEach(function (h) {
      var li = document.createElement('li');
      li.className = h.level === 3 ? 'av-toc-sub' : 'av-toc-main';
      var a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.text;
      li.appendChild(a);
      list.appendChild(li);
    });
    nav.appendChild(list);
    mountEl.appendChild(nav);
    return nav;
  }

  return {
    estimateReadingTimeMinutes: estimateReadingTimeMinutes,
    extractHeadings: extractHeadings,
    mountFloatingToc: mountFloatingToc
  };
}));

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMobileFooterAccordion = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function isMobileViewport(widthPx, breakpointPx) {
    if (typeof widthPx !== 'number' || !Number.isFinite(widthPx) || widthPx < 0) {
      throw new Error('widthPx must be a non-negative finite number.');
    }
    var bp = typeof breakpointPx === 'number' && breakpointPx > 0 ? breakpointPx : 768;
    return widthPx < bp;
  }

  function computeSectionStates(sections, openIds, isMobile) {
    if (!Array.isArray(sections)) {
      throw new Error('sections must be an array.');
    }
    var openSet = openIds instanceof Set ? openIds : new Set(Array.isArray(openIds) ? openIds : []);
    return sections.map(function (sec) {
      if (!sec || !sec.id) {
        throw new Error('Each section must have a non-empty id.');
      }
      return {
        id: String(sec.id),
        title: String(sec.title || sec.id),
        links: Array.isArray(sec.links) ? sec.links : [],
        expanded: isMobile ? openSet.has(String(sec.id)) : true
      };
    });
  }

  function toggleSectionId(openIds, id) {
    var next = new Set(openIds instanceof Set ? openIds : Array.isArray(openIds) ? openIds : []);
    var key = String(id);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var sections = Array.isArray(opts.sections) && opts.sections.length > 0 ? opts.sections : [
      { id: 'explore', title: 'Explore', links: [{ label: 'All Games', href: '#games' }, { label: 'Featured', href: '#featured' }] },
      { id: 'community', title: 'Community', links: [{ label: 'Contribute', href: '#contribute' }, { label: 'Issues', href: '#issues' }] },
      { id: 'about', title: 'About', links: [{ label: 'Accessibility', href: '#a11y' }, { label: 'License', href: '#license' }] }
    ];
    var breakpoint = typeof opts.breakpoint === 'number' ? opts.breakpoint : 768;
    var openIds = new Set();

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'mfa-grid';
    container.appendChild(rootEl);

    function render() {
      var width = typeof window !== 'undefined' ? window.innerWidth : 1024;
      var mobile = isMobileViewport(width, breakpoint);
      var states = computeSectionStates(sections, openIds, mobile);

      rootEl.innerHTML = states.map(function (s) {
        var panelId = 'mfa-panel-' + s.id;
        var listHtml = s.links.map(function (lk) {
          return '<li><a class="mfa-link" href="' + lk.href + '">' + lk.label + '</a></li>';
        }).join('');
        return '<section class="mfa-section' + (s.expanded ? ' mfa-open' : '') + '">' +
          '<button type="button" class="mfa-trigger" data-id="' + s.id + '" aria-expanded="' +
          String(s.expanded) + '" aria-controls="' + panelId + '">' +
          '<span>' + s.title + '</span><span class="mfa-chevron" aria-hidden="true">' + (s.expanded ? '-' : '+') + '</span>' +
          '</button>' +
          '<ul id="' + panelId + '" class="mfa-list">' + listHtml + '</ul>' +
          '</section>';
      }).join('');
    }

    rootEl.addEventListener('click', function (evt) {
      var btn = evt.target.closest('.mfa-trigger');
      if (!btn) return;
      var width = typeof window !== 'undefined' ? window.innerWidth : 1024;
      if (!isMobileViewport(width, breakpoint)) return;
      openIds = toggleSectionId(openIds, btn.getAttribute('data-id'));
      render();
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', render);
    }

    render();

    return {
      render: render,
      destroy: function () {
        if (typeof window !== 'undefined') {
          window.removeEventListener('resize', render);
        }
        container.innerHTML = '';
      }
    };
  }

  return {
    isMobileViewport: isMobileViewport,
    computeSectionStates: computeSectionStates,
    toggleSectionId: toggleSectionId,
    mount: mount
  };
}));

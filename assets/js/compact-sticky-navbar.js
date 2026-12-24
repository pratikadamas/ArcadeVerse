(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCompactStickyNavbar = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function shouldShrinkNavbar(scrollY, thresholdPx) {
    if (typeof scrollY !== 'number' || !Number.isFinite(scrollY) || scrollY < 0) {
      throw new Error('scrollY must be a non-negative finite number.');
    }
    var threshold = typeof thresholdPx === 'number' && thresholdPx >= 0 ? thresholdPx : 48;
    return scrollY > threshold;
  }

  function resolveActiveRoute(routes, currentHash) {
    if (!Array.isArray(routes) || routes.length === 0) {
      return null;
    }
    var target = typeof currentHash === 'string' ? currentHash.trim() : '';
    for (var i = 0; i < routes.length; i++) {
      if (routes[i].href === target) return routes[i];
    }
    return routes[0];
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var threshold = typeof opts.threshold === 'number' ? opts.threshold : 48;
    var routes = Array.isArray(opts.routes) && opts.routes.length > 0 ? opts.routes : [
      { id: 'catalog', label: 'Catalog', href: '#catalog' },
      { id: 'featured', label: 'Featured', href: '#featured' },
      { id: 'about', label: 'About', href: '#about' }
    ];

    container.innerHTML = '';
    var nav = document.createElement('nav');
    nav.className = 'csn-nav';
    nav.setAttribute('aria-label', 'Primary navigation');

    var linksHtml = routes.map(function (r) {
      return '<a class="csn-link" href="' + r.href + '" data-id="' + r.id + '">' + r.label + '</a>';
    }).join('');

    nav.innerHTML =
      '<div class="csn-inner">' +
      '  <span class="csn-brand">ArcadeVerse</span>' +
      '  <div class="csn-links">' + linksHtml + '</div>' +
      '  <span class="csn-route-badge" aria-live="polite"></span>' +
      '</div>';

    container.appendChild(nav);

    var badgeEl = nav.querySelector('.csn-route-badge');
    var linkEls = nav.querySelectorAll('.csn-link');

    function update() {
      var scrollY = typeof window !== 'undefined' ? (window.scrollY || 0) : 0;
      var shrunk = shouldShrinkNavbar(scrollY, threshold);
      nav.classList.toggle('csn-shrunk', shrunk);

      var hash = typeof window !== 'undefined' && window.location ? window.location.hash : '';
      var active = resolveActiveRoute(routes, hash);
      if (active) {
        badgeEl.textContent = active.label;
        for (var i = 0; i < linkEls.length; i++) {
          var isCurr = linkEls[i].getAttribute('data-id') === active.id;
          if (isCurr) linkEls[i].setAttribute('aria-current', 'page');
          else linkEls[i].removeAttribute('aria-current');
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('scroll', update, { passive: true });
      window.addEventListener('hashchange', update);
    }

    update();

    return {
      update: update,
      destroy: function () {
        if (typeof window !== 'undefined') {
          window.removeEventListener('scroll', update);
          window.removeEventListener('hashchange', update);
        }
        container.innerHTML = '';
      }
    };
  }

  return {
    shouldShrinkNavbar: shouldShrinkNavbar,
    resolveActiveRoute: resolveActiveRoute,
    mount: mount
  };
}));

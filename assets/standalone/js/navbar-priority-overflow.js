(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeNavbarPriorityOverflow = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function partitionNavLinks(widths, containerWidth, moreBtnWidth, gap) {
    var safeGap = typeof gap === 'number' && gap >= 0 ? gap : 8;
    var safeMore = typeof moreBtnWidth === 'number' && moreBtnWidth >= 0 ? moreBtnWidth : 88;
    if (!Array.isArray(widths) || widths.length === 0) {
      return { visibleIndices: [], overflowIndices: [] };
    }
    var total = 0;
    for (var i = 0; i < widths.length; i += 1) {
      total += Math.max(0, Number(widths[i]) || 0) + (i > 0 ? safeGap : 0);
    }
    if (total <= containerWidth) {
      return {
        visibleIndices: widths.map(function (_, idx) { return idx; }),
        overflowIndices: []
      };
    }

    var available = Math.max(0, containerWidth - safeMore - safeGap);
    var used = 0;
    var visibleIndices = [];
    var overflowIndices = [];
    for (var j = 0; j < widths.length; j += 1) {
      var w = Math.max(0, Number(widths[j]) || 0);
      var nextUsed = used + w + (visibleIndices.length > 0 ? safeGap : 0);
      if (nextUsed <= available) {
        visibleIndices.push(j);
        used = nextUsed;
      } else {
        overflowIndices.push(j);
      }
    }
    return { visibleIndices: visibleIndices, overflowIndices: overflowIndices };
  }

  function createPriorityOverflowController(navEl, options) {
    if (!navEl || typeof document === 'undefined') return null;
    var opts = options || {};
    var links = Array.prototype.slice.call(navEl.querySelectorAll(opts.itemSelector || 'a, button'));
    var moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'av-nav-more-btn';
    moreBtn.setAttribute('aria-expanded', 'false');
    moreBtn.setAttribute('aria-haspopup', 'menu');
    moreBtn.textContent = opts.moreLabel || 'More';

    var menu = document.createElement('div');
    menu.className = 'av-nav-more-menu';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;

    var wrap = document.createElement('div');
    wrap.className = 'av-nav-more-wrap';
    wrap.appendChild(moreBtn);
    wrap.appendChild(menu);
    navEl.appendChild(wrap);

    function setOpen(open) {
      menu.hidden = !open;
      moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        var first = menu.querySelector('[role="menuitem"]');
        if (first) first.focus();
      }
    }

    function updateLayout() {
      var widths = links.map(function (el) {
        el.hidden = false;
        return el.getBoundingClientRect().width || 80;
      });
      var res = partitionNavLinks(widths, navEl.clientWidth || 640, 88, 8);
      menu.innerHTML = '';
      links.forEach(function (el, idx) {
        var inOverflow = res.overflowIndices.indexOf(idx) !== -1;
        el.hidden = inOverflow;
        if (inOverflow) {
          var clone = el.cloneNode(true);
          clone.hidden = false;
          clone.setAttribute('role', 'menuitem');
          menu.appendChild(clone);
        }
      });
      wrap.hidden = res.overflowIndices.length === 0;
      if (wrap.hidden) setOpen(false);
    }

    moreBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setOpen(menu.hidden);
    });

    document.addEventListener('click', function (e) {
      if (!wrap.contains(e.target)) setOpen(false);
    });

    wrap.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        setOpen(false);
        moreBtn.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        var items = Array.prototype.slice.call(menu.querySelectorAll('[role="menuitem"]'));
        if (!items.length) return;
        e.preventDefault();
        var cur = items.indexOf(document.activeElement);
        var next = e.key === 'ArrowDown' ? (cur + 1) % items.length : (cur - 1 + items.length) % items.length;
        items[next].focus();
      }
    });

    window.addEventListener('resize', updateLayout);
    updateLayout();
    return { updateLayout: updateLayout, setOpen: setOpen };
  }

  return {
    partitionNavLinks: partitionNavLinks,
    createPriorityOverflowController: createPriorityOverflowController
  };
}));

/* Issue #4389: Passive Scroll & RAF-Coalesced Resize Helper */
(function initRafGuard_4389() {
  let rafId = 0;
  function schedule(fn) {
    if (rafId) return rafId;
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
    rafId = raf(function () {
      rafId = 0;
      if (typeof fn === "function") fn();
    });
    return rafId;
  }
  function cancel() {
    if (!rafId) return;
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    else clearTimeout(rafId);
    rafId = 0;
  }
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("message", function (event) {
      if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") cancel();
    });
  }
  if (typeof globalThis !== "undefined") globalThis.__avRafGuard_4389 = { schedule, cancel };
})();

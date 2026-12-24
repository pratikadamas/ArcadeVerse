/**
 * ArcadeVerse - Multi-Column Sticky Catalog Sub-Header with Live Filter Match Counter
 * Architectural Implementation for Issue #1630
 *
 * - Pure formatMatchSummary(visibleCount, totalCount, activeCategory) with accurate
 *   0, 1, and N pluralization.
 * - Toggles sticky sub-bar visibility via IntersectionObserver or scroll threshold
 *   without layout shift.
 * - 100% Pure Vanilla JS; zero dependencies, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeStickyCatalogSubbar = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function toNonNegInt(n) {
    var val = Number(n);
    if (!Number.isFinite(val) || val < 0) return 0;
    return Math.floor(val);
  }

  /**
   * Formats live match count summary and active category label.
   */
  function formatMatchSummary(visibleCount, totalCount, activeCategory) {
    var visible = toNonNegInt(visibleCount);
    var total = toNonNegInt(totalCount);
    var noun = total === 1 ? 'Game' : 'Games';
    var cat =
      activeCategory && String(activeCategory).trim() && String(activeCategory).toLowerCase() !== 'all'
        ? String(activeCategory).trim()
        : 'All Categories';

    var text;
    if (visible === 0) {
      text = 'No matching games (0 of ' + total + ' ' + noun + ')';
    } else {
      text = 'Showing ' + visible + ' of ' + total + ' ' + noun;
    }

    return {
      text: text,
      categoryLabel: cat,
      visibleCount: visible,
      totalCount: total,
      isEmpty: visible === 0
    };
  }

  function StickyCatalogSubbar(options) {
    var opts = options || {};
    this._doc = opts.document || (typeof document !== 'undefined' ? document : null);
    this._win = opts.window || (typeof window !== 'undefined' ? window : null);
    this._thresholdPx = Number.isFinite(opts.thresholdPx) ? opts.thresholdPx : 260;
    this._el = opts.element || null;
    this._visible = false;
    this._observer = null;
    this._scrollHandler = null;
  }

  StickyCatalogSubbar.prototype.isVisible = function () {
    return this._visible;
  };

  StickyCatalogSubbar.prototype.setVisible = function (flag) {
    this._visible = Boolean(flag);
    if (this._el && this._el.classList) {
      if (this._visible) {
        this._el.classList.add('is-visible');
        this._el.setAttribute('aria-hidden', 'false');
      } else {
        this._el.classList.remove('is-visible');
        this._el.setAttribute('aria-hidden', 'true');
      }
    }
    return this._visible;
  };

  StickyCatalogSubbar.prototype.update = function (visibleCount, totalCount, activeCategory) {
    var summary = formatMatchSummary(visibleCount, totalCount, activeCategory);
    if (this._el) {
      var sumEl = this._el.querySelector('.scs-summary');
      var catEl = this._el.querySelector('.scs-category-pill');
      if (sumEl) {
        sumEl.textContent = summary.text;
        if (summary.isEmpty) sumEl.classList.add('is-empty');
        else sumEl.classList.remove('is-empty');
      }
      if (catEl) {
        catEl.textContent = summary.categoryLabel;
      }
    }
    return summary;
  };

  StickyCatalogSubbar.prototype.observe = function (sentinelEl) {
    var self = this;
    if (
      sentinelEl &&
      this._win &&
      typeof this._win.IntersectionObserver === 'function'
    ) {
      this._observer = new this._win.IntersectionObserver(function (entries) {
        if (entries && entries[0]) {
          self.setVisible(!entries[0].isIntersecting);
        }
      });
      this._observer.observe(sentinelEl);
      return true;
    }

    if (this._win && typeof this._win.addEventListener === 'function') {
      this._scrollHandler = function () {
        var y = self._win.scrollY || self._win.pageYOffset || 0;
        self.setVisible(y >= self._thresholdPx);
      };
      this._win.addEventListener('scroll', this._scrollHandler, { passive: true });
      this._scrollHandler();
      return true;
    }
    return false;
  };

  StickyCatalogSubbar.prototype.destroy = function () {
    if (this._observer && typeof this._observer.disconnect === 'function') {
      this._observer.disconnect();
      this._observer = null;
    }
    if (this._win && this._scrollHandler && typeof this._win.removeEventListener === 'function') {
      this._win.removeEventListener('scroll', this._scrollHandler);
      this._scrollHandler = null;
    }
  };

  function mountStickySubbar(container) {
    if (typeof document === 'undefined' || !container) return null;
    var bar = document.createElement('div');
    bar.id = 'sticky-catalog-subbar';
    bar.className = 'sticky-catalog-subbar';
    bar.setAttribute('aria-live', 'polite');
    bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML =
      '<span class="scs-summary">Showing 0 of 0 Games</span>' +
      '<span class="scs-category-pill">All Categories</span>';
    container.prepend(bar);

    var ctrl = new StickyCatalogSubbar({ element: bar });
    var sentinel = document.getElementById('search-box-wrapper');
    ctrl.observe(sentinel);
    return ctrl;
  }

  return {
    formatMatchSummary: formatMatchSummary,
    StickyCatalogSubbar: StickyCatalogSubbar,
    mountStickySubbar: mountStickySubbar
  };
});


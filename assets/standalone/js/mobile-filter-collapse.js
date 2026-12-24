/**
 * Responsive Sticky Filter Bar Auto-Collapse on Mobile Scroll Controller
 * Tracks scroll direction with hysteresis threshold (> 48px downward scroll collapses secondary chips).
 * Pure Vanilla JS/CSS3, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MobileFilterCollapse = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const DEFAULT_CONFIG = {
    thresholdPx: 48,
    mobileBreakpoint: 768,
    collapseClass: 'is-auto-collapsed',
    pinnedClass: 'is-pinned'
  };

  /**
   * Helper pure function to calculate scroll direction state with hysteresis.
   * @param {number} currentY - Current scroll Y position.
   * @param {number} lastY - Previous scroll Y position.
   * @param {boolean} currentlyCollapsed - Whether currently collapsed.
   * @param {boolean} isManuallyPinned - Whether manual toggle override is locked.
   * @param {number} threshold - Scroll delta required to trigger collapse.
   * @param {boolean} isMobile - Whether viewport is mobile width.
   * @returns {{ shouldCollapse: boolean, newLastY: number }}
   */
  function evaluateScrollState(currentY, lastY, currentlyCollapsed, isManuallyPinned, threshold = 48, isMobile = true) {
    if (!isMobile) {
      return { shouldCollapse: false, newLastY: currentY };
    }

    if (isManuallyPinned) {
      return { shouldCollapse: false, newLastY: currentY };
    }

    const delta = currentY - lastY;

    // Scrolling down past threshold collapses
    if (delta > threshold && currentY > threshold) {
      return { shouldCollapse: true, newLastY: currentY };
    }

    // Scrolling up restores filter bar
    if (delta < -threshold || currentY <= threshold) {
      return { shouldCollapse: false, newLastY: currentY };
    }

    // Retain previous state when within hysteresis window
    return { shouldCollapse: currentlyCollapsed, newLastY: lastY };
  }

  class FilterCollapseController {
    constructor(wrapperElement, options = {}) {
      this.wrapper = wrapperElement || null;
      this.config = Object.assign({}, DEFAULT_CONFIG, options);
      this.lastScrollY = 0;
      this.isCollapsed = false;
      this.isPinned = false;
      this.toggleButton = null;
      this._boundScrollHandler = null;
      this._boundResizeHandler = null;
    }

    init() {
      if (!this.wrapper && typeof document !== 'undefined') {
        this.wrapper = document.querySelector('.sticky-filter-wrapper');
      }
      if (!this.wrapper) return;

      this.createTogglePill();
      this.lastScrollY = typeof window !== 'undefined' ? window.scrollY : 0;

      this._boundScrollHandler = () => this.onScroll();
      this._boundResizeHandler = () => this.onResize();

      if (typeof window !== 'undefined') {
        window.addEventListener('scroll', this._boundScrollHandler, { passive: true });
        window.addEventListener('resize', this._boundResizeHandler, { passive: true });
      }
    }

    createTogglePill() {
      if (typeof document === 'undefined') return;

      let pill = this.wrapper.querySelector('.mobile-filter-toggle-pill');
      if (!pill) {
        pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'mobile-filter-toggle-pill';
        pill.setAttribute('aria-label', 'Toggle filters bar');
        pill.innerHTML = '<span class="pill-text">Filters</span> <span class="chevron-icon">&#9660;</span>';
        
        pill.addEventListener('click', () => this.toggleManualPin());
        this.wrapper.appendChild(pill);
      }
      this.toggleButton = pill;
    }

    toggleManualPin() {
      this.isPinned = !this.isPinned;
      if (this.isPinned) {
        this.setCollapsed(false);
      } else {
        this.setCollapsed(true);
      }

      if (this.toggleButton) {
        this.toggleButton.classList.toggle(this.config.pinnedClass, this.isPinned);
        const textSpan = this.toggleButton.querySelector('.pill-text');
        if (textSpan) {
          textSpan.textContent = this.isPinned ? 'Locked' : 'Filters';
        }
      }
    }

    setCollapsed(collapsed) {
      this.isCollapsed = collapsed;
      if (this.wrapper) {
        this.wrapper.classList.toggle(this.config.collapseClass, collapsed);
      }
    }

    isMobile() {
      if (typeof window === 'undefined') return false;
      return window.innerWidth <= this.config.mobileBreakpoint;
    }

    onScroll() {
      if (typeof window === 'undefined') return;
      const currentY = window.scrollY;
      const res = evaluateScrollState(
        currentY,
        this.lastScrollY,
        this.isCollapsed,
        this.isPinned,
        this.config.thresholdPx,
        this.isMobile()
      );

      this.lastScrollY = res.newLastY;
      if (this.isCollapsed !== res.shouldCollapse) {
        this.setCollapsed(res.shouldCollapse);
      }
    }

    onResize() {
      if (!this.isMobile()) {
        // Reset collapsed state on desktop viewports
        this.setCollapsed(false);
        this.isPinned = false;
        if (this.toggleButton) {
          this.toggleButton.classList.remove(this.config.pinnedClass);
        }
      }
    }

    destroy() {
      if (typeof window !== 'undefined') {
        if (this._boundScrollHandler) window.removeEventListener('scroll', this._boundScrollHandler);
        if (this._boundResizeHandler) window.removeEventListener('resize', this._boundResizeHandler);
      }
      if (this.toggleButton && this.toggleButton.parentNode) {
        this.toggleButton.parentNode.removeChild(this.toggleButton);
      }
      if (this.wrapper) {
        this.wrapper.classList.remove(this.config.collapseClass);
      }
      this.wrapper = null;
      this.toggleButton = null;
    }
  }

  return {
    evaluateScrollState,
    FilterCollapseController
  };
}));

/* Issue #4391: Passive Scroll & RAF-Coalesced Resize Helper */
(function initRafGuard_4391() {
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
  if (typeof globalThis !== "undefined") globalThis.__avRafGuard_4391 = { schedule, cancel };
})();

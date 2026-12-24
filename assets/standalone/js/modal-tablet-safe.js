/**
 * Game Modal Safe Viewport Margins & Tablet Landscape Padding Polish Helper
 * Computes safe modal bounds across tablet landscape, mobile portrait, and desktop dimensions.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ModalTabletSafe = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  /**
   * Computes safe modal bounds ensuring margin breathing room and non-negative values.
   * @param {number} viewportW - Viewport width in px
   * @param {number} viewportH - Viewport height in px
   * @param {{top?: number, bottom?: number, left?: number, right?: number}} [insets]
   * @returns {{
   *   isTabletLandscape: boolean,
   *   isMobilePortrait: boolean,
   *   isDesktop: boolean,
   *   maxWidth: number,
   *   maxHeight: number,
   *   paddingLeft: number,
   *   paddingRight: number,
   *   touchTargetMin: number
   * }}
   */
  function computeSafeModalBounds(viewportW, viewportH, insets = {}) {
    const w = Math.max(0, Number(viewportW) || 0);
    const h = Math.max(0, Number(viewportH) || 0);

    const safeTop = Math.max(0, Number(insets.top) || 0);
    const safeBottom = Math.max(0, Number(insets.bottom) || 0);
    const safeLeft = Math.max(0, Number(insets.left) || 0);
    const safeRight = Math.max(0, Number(insets.right) || 0);

    const isLandscape = w > h;
    const isTabletLandscape = isLandscape && w >= 768 && w <= 1080;
    const isMobilePortrait = !isLandscape && w < 768;
    const isDesktop = w > 1080;

    let marginH = 32;
    let marginW = 40;

    if (isTabletLandscape) {
      marginH = 24 + safeTop + safeBottom;
      marginW = 32 + safeLeft + safeRight;
    } else if (isMobilePortrait) {
      marginH = 16 + safeTop + safeBottom;
      marginW = 16 + safeLeft + safeRight;
    }

    const calculatedMaxHeight = Math.max(0, h - marginH);
    const calculatedMaxWidth = Math.min(w - marginW, isTabletLandscape ? 980 : 1200);

    return {
      isTabletLandscape,
      isMobilePortrait,
      isDesktop,
      maxWidth: Math.max(0, calculatedMaxWidth),
      maxHeight: Math.max(0, calculatedMaxHeight),
      paddingLeft: Math.max(16, safeLeft),
      paddingRight: Math.max(16, safeRight),
      touchTargetMin: isTabletLandscape ? 44 : 36
    };
  }

  class ModalSafeObserver {
    constructor(modalElement) {
      this.modal = modalElement || null;
      this._boundResize = null;
    }

    init() {
      if (typeof window === 'undefined') return;
      this._boundResize = () => this.applySafeStyles();
      window.addEventListener('resize', this._boundResize, { passive: true });
      this.applySafeStyles();
    }

    applySafeStyles() {
      if (!this.modal || typeof window === 'undefined') return;

      const bounds = computeSafeModalBounds(window.innerWidth, window.innerHeight);
      this.modal.style.maxWidth = `${bounds.maxWidth}px`;
      this.modal.style.maxHeight = `${bounds.maxHeight}px`;

      if (bounds.isTabletLandscape) {
        this.modal.classList.add('is-tablet-landscape-safe');
      } else {
        this.modal.classList.remove('is-tablet-landscape-safe');
      }
    }

    destroy() {
      if (typeof window !== 'undefined' && this._boundResize) {
        window.removeEventListener('resize', this._boundResize);
      }
      this.modal = null;
    }
  }

  return {
    computeSafeModalBounds,
    ModalSafeObserver
  };
}));

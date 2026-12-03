/**
 * Game Card Thumbnail Hover Zoom Micro-Transition with Reduced-Motion Guard
 * Manages thumbnail zoom micro-transition preferences in localStorage,
 * applies body classes, and monitors system prefers-reduced-motion state.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CardThumbZoom = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const STORAGE_KEY = 'arcadeverse_thumb_zoom';
  const DISABLED_CLASS = 'arcade-thumb-zoom-disabled';

  /**
   * Reads persisted preference or defaults to true.
   * @param {Storage} [customStorage]
   * @returns {boolean}
   */
  function getZoomPreference(customStorage) {
    const storage = customStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!storage) return true;
    const val = storage.getItem(STORAGE_KEY);
    return val !== 'false';
  }

  /**
   * Persists zoom preference.
   * @param {boolean} enabled
   * @param {Storage} [customStorage]
   */
  function setZoomPreference(enabled, customStorage) {
    const storage = customStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!storage) return;
    storage.setItem(STORAGE_KEY, enabled ? 'true' : 'false');
  }

  /**
   * Checks whether system prefers-reduced-motion is currently active.
   * @returns {boolean}
   */
  function isReducedMotionActive() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  class ThumbZoomController {
    constructor(options = {}) {
      this.storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      this.isEnabled = getZoomPreference(this.storage);
      this._boundMediaHandler = null;
    }

    init() {
      this.applyClass();

      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        this._boundMediaHandler = () => this.applyClass();
        if (typeof mediaQuery.addEventListener === 'function') {
          mediaQuery.addEventListener('change', this._boundMediaHandler);
        } else if (typeof mediaQuery.addListener === 'function') {
          mediaQuery.addListener(this._boundMediaHandler);
        }
      }
    }

    applyClass() {
      if (typeof document === 'undefined' || !document.body) return;

      const shouldDisable = !this.isEnabled || isReducedMotionActive();
      document.body.classList.toggle(DISABLED_CLASS, shouldDisable);
    }

    setEnabled(enabled) {
      this.isEnabled = !!enabled;
      setZoomPreference(this.isEnabled, this.storage);
      this.applyClass();
      return this.isEnabled;
    }

    toggle() {
      return this.setEnabled(!this.isEnabled);
    }

    destroy() {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && this._boundMediaHandler) {
        const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (typeof mediaQuery.removeEventListener === 'function') {
          mediaQuery.removeEventListener('change', this._boundMediaHandler);
        } else if (typeof mediaQuery.removeListener === 'function') {
          mediaQuery.removeListener(this._boundMediaHandler);
        }
      }
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.remove(DISABLED_CLASS);
      }
    }
  }

  return {
    STORAGE_KEY,
    DISABLED_CLASS,
    getZoomPreference,
    setZoomPreference,
    isReducedMotionActive,
    ThumbZoomController
  };
}));

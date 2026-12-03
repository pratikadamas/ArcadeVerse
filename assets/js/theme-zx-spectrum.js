/**
 * 1984 ZX Spectrum Theme Controller
 * Manages Sinclair ZX Spectrum 8-color + Bright palette, animated cassette tape loader border,
 * and localStorage preference persistence with reduced-motion support.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ThemeZxSpectrum = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const THEME_ID = 'zx-spectrum-1984';
  const STORAGE_KEY_STRIPES = 'arcadeverse_zx_tape_stripes';

  const COLOR_TOKENS = {
    black: '#000000',
    blue: '#0000d7',
    red: '#d70000',
    magenta: '#d700d7',
    green: '#00d700',
    cyan: '#00d7d7',
    yellow: '#d7d700',
    white: '#d7d7d7',
    brightBlue: '#0000ff',
    brightRed: '#ff0000',
    brightGreen: '#00ff00',
    brightCyan: '#00ffff',
    brightYellow: '#ffff00',
    brightWhite: '#ffffff'
  };

  class ThemeZxSpectrumController {
    constructor(options = {}) {
      this.storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      this.tapeStripesEnabled = this.loadStripesPref();
      this.themeActive = false;
    }

    loadStripesPref() {
      if (!this.storage) return true;
      const saved = this.storage.getItem(STORAGE_KEY_STRIPES);
      return saved !== 'false';
    }

    setTapeStripes(enabled) {
      this.tapeStripesEnabled = !!enabled;
      if (this.storage) {
        this.storage.setItem(STORAGE_KEY_STRIPES, this.tapeStripesEnabled ? 'true' : 'false');
      }
      this.apply();
      return this.tapeStripesEnabled;
    }

    toggleTapeStripes() {
      return this.setTapeStripes(!this.tapeStripesEnabled);
    }

    apply() {
      if (typeof document === 'undefined' || !document.body) return;

      if (this.themeActive) {
        document.body.classList.add('theme-zx-spectrum-1984');
        document.body.classList.toggle('zx-tape-stripes-active', this.tapeStripesEnabled);
      } else {
        document.body.classList.remove('theme-zx-spectrum-1984', 'zx-tape-stripes-active');
      }
    }

    activate() {
      this.themeActive = true;
      this.apply();
    }

    deactivate() {
      this.themeActive = false;
      this.apply();
    }
  }

  return {
    THEME_ID,
    COLOR_TOKENS,
    STORAGE_KEY_STRIPES,
    ThemeZxSpectrumController
  };
}));

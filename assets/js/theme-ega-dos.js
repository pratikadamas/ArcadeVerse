/**
 * 1986 EGA 16-Color DOS Text Mode Theme Controller
 * Manages full 16-color IBM EGA palette, CP437 box-drawing double-borders,
 * blinking cursor accents, and localStorage persistence.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ThemeEgaDos = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const THEME_ID = 'ega-16-dos';
  const STORAGE_KEY_BLINK = 'arcadeverse_ega_blink';

  const EGA_PALETTE = {
    black: '#000000',
    blue: '#0000aa',
    green: '#00aa00',
    cyan: '#00aaaa',
    red: '#aa0000',
    magenta: '#aa00aa',
    brown: '#aa5500',
    lightGrey: '#aaaaaa',
    darkGrey: '#555555',
    brightBlue: '#5555ff',
    brightGreen: '#55ff55',
    brightCyan: '#55ffff',
    brightRed: '#ff5555',
    brightMagenta: '#ff55ff',
    yellow: '#ffff55',
    white: '#ffffff'
  };

  class ThemeEgaDosController {
    constructor(options = {}) {
      this.storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      this.blinkEnabled = this.loadBlinkPref();
      this.themeActive = false;
    }

    loadBlinkPref() {
      if (!this.storage) return true;
      return this.storage.getItem(STORAGE_KEY_BLINK) !== 'false';
    }

    setBlink(enabled) {
      this.blinkEnabled = !!enabled;
      if (this.storage) {
        this.storage.setItem(STORAGE_KEY_BLINK, this.blinkEnabled ? 'true' : 'false');
      }
      this.apply();
      return this.blinkEnabled;
    }

    toggleBlink() {
      return this.setBlink(!this.blinkEnabled);
    }

    apply() {
      if (typeof document === 'undefined' || !document.body) return;

      if (this.themeActive) {
        document.body.classList.add('theme-ega-16-dos');
        document.body.classList.toggle('ega-blink-active', this.blinkEnabled);
      } else {
        document.body.classList.remove('theme-ega-16-dos', 'ega-blink-active');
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
    EGA_PALETTE,
    STORAGE_KEY_BLINK,
    ThemeEgaDosController
  };
}));

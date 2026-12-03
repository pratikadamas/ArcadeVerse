/**
 * 1991 Super Nintendo Lavender-Violet Theme Controller
 * Manages SNES two-tone cool grey surfaces, tactile concave/convex lavender-violet buttons,
 * optional Mode-7 perspective grid backdrop, and localStorage persistence.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ThemeSnesPurple = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const THEME_ID = 'snes-lavender-1991';
  const STORAGE_KEY_MODE7 = 'arcadeverse_snes_mode7';

  const PALETTE = {
    shellLight: '#d4d3d8',
    shellDark: '#8e8d94',
    lavender: '#a69cd6',
    violet: '#523091',
    ink: '#1e1c26',
    slotGrey: '#68676f'
  };

  class ThemeSnesPurpleController {
    constructor(options = {}) {
      this.storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      this.mode7Enabled = this.loadMode7Pref();
      this.themeActive = false;
    }

    loadMode7Pref() {
      if (!this.storage) return false;
      return this.storage.getItem(STORAGE_KEY_MODE7) === 'true';
    }

    setMode7(enabled) {
      this.mode7Enabled = !!enabled;
      if (this.storage) {
        this.storage.setItem(STORAGE_KEY_MODE7, this.mode7Enabled ? 'true' : 'false');
      }
      this.apply();
      return this.mode7Enabled;
    }

    toggleMode7() {
      return this.setMode7(!this.mode7Enabled);
    }

    apply() {
      if (typeof document === 'undefined' || !document.body) return;

      if (this.themeActive) {
        document.body.classList.add('theme-snes-purple-1991');
        document.body.classList.toggle('snes-mode7-active', this.mode7Enabled);
      } else {
        document.body.classList.remove('theme-snes-purple-1991', 'snes-mode7-active');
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
    PALETTE,
    STORAGE_KEY_MODE7,
    ThemeSnesPurpleController
  };
}));

/**
 * Authentic 1981 IBM PC CGA 4-Color Theme Controller
 * Handles CGA Palette 1 (Cyan/Magenta) and Palette 0 (Green/Red/Yellow) switching,
 * scanline simulation toggle, and state persistence in localStorage.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ThemeIbmCga = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const THEME_ID = 'ibm-pc-cga';
  const STORAGE_KEY_PALETTE = 'arcadeverse_cga_palette';
  const STORAGE_KEY_SCANLINES = 'arcadeverse_cga_scanlines';

  const PALETTES = {
    palette1: {
      name: 'CGA Palette 1 (Cyan/Magenta)',
      black: '#000000',
      cyan: '#55ffff',
      magenta: '#ff55ff',
      white: '#ffffff',
      cssClass: 'cga-palette-1'
    },
    palette0: {
      name: 'CGA Palette 0 (Green/Red/Yellow)',
      black: '#000000',
      green: '#55ff55',
      red: '#ff5555',
      yellow: '#ffff55',
      cssClass: 'cga-palette-0'
    }
  };

  class ThemeIbmCgaController {
    constructor(options = {}) {
      this.storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      this.currentPalette = this.loadPalette();
      this.scanlinesEnabled = this.loadScanlines();
      this.themeActive = false;
    }

    loadPalette() {
      if (!this.storage) return 'palette1';
      const saved = this.storage.getItem(STORAGE_KEY_PALETTE);
      return (saved === 'palette0' || saved === 'palette1') ? saved : 'palette1';
    }

    savePalette(paletteKey) {
      this.currentPalette = paletteKey === 'palette0' ? 'palette0' : 'palette1';
      if (this.storage) {
        this.storage.setItem(STORAGE_KEY_PALETTE, this.currentPalette);
      }
      this.apply();
      return this.currentPalette;
    }

    loadScanlines() {
      if (!this.storage) return false;
      return this.storage.getItem(STORAGE_KEY_SCANLINES) === 'true';
    }

    setScanlines(enabled) {
      this.scanlinesEnabled = !!enabled;
      if (this.storage) {
        this.storage.setItem(STORAGE_KEY_SCANLINES, this.scanlinesEnabled ? 'true' : 'false');
      }
      this.apply();
      return this.scanlinesEnabled;
    }

    apply() {
      if (typeof document === 'undefined' || !document.body) return;

      if (this.themeActive) {
        document.body.classList.add('theme-ibm-cga');
        document.body.setAttribute('data-cga-palette', this.currentPalette);

        if (this.currentPalette === 'palette0') {
          document.body.classList.remove('cga-palette-1');
          document.body.classList.add('cga-palette-0');
        } else {
          document.body.classList.remove('cga-palette-0');
          document.body.classList.add('cga-palette-1');
        }

        document.body.classList.toggle('cga-scanlines-active', this.scanlinesEnabled);
      } else {
        document.body.classList.remove('theme-ibm-cga', 'cga-palette-0', 'cga-palette-1', 'cga-scanlines-active');
        document.body.removeAttribute('data-cga-palette');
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

    toggleSubPalette() {
      const next = this.currentPalette === 'palette1' ? 'palette0' : 'palette1';
      return this.savePalette(next);
    }
  }

  return {
    THEME_ID,
    PALETTES,
    STORAGE_KEY_PALETTE,
    STORAGE_KEY_SCANLINES,
    ThemeIbmCgaController
  };
}));

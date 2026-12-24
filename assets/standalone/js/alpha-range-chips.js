/**
 * Alphabetical Range Chips (All, A-F, G-M, N-S, T-Z, #) Filter Bar Helper
 * Categorizes and filters games by initial character ranges, normalizes whitespace/punctuation,
 * and calculates exact bucket counts across the catalog without mutating game records.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AlphaRangeChips = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const RANGE_KEYS = ['ALL', 'A-F', 'G-M', 'N-S', 'T-Z', 'NUM'];

  /**
   * Normalizes game title and extracts the effective sorting leading character.
   * Strips leading punctuation, quotes, symbols, or whitespace.
   * @param {string} title
   * @returns {string} Uppercase character or '#'
   */
  function getLeadingChar(title) {
    if (typeof title !== 'string') return '#';
    const trimmed = title.trim();
    if (!trimmed) return '#';

    // Strip leading non-alphanumeric chars (e.g. quotes, brackets, dashes)
    const cleaned = trimmed.replace(/^[^a-zA-Z0-9]+/, '');
    if (!cleaned) return '#';

    const firstChar = cleaned.charAt(0).toUpperCase();
    if (firstChar >= 'A' && firstChar <= 'Z') {
      return firstChar;
    }
    return '#';
  }

  /**
   * Evaluates if a game title matches an alphabetical range key.
   * @param {string} title - Game title
   * @param {string} rangeKey - 'ALL', 'A-F', 'G-M', 'N-S', 'T-Z', 'NUM' (or '#')
   * @returns {boolean}
   */
  function matchesAlphaRange(title, rangeKey) {
    const key = String(rangeKey || 'ALL').toUpperCase();
    if (key === 'ALL') return true;

    const char = getLeadingChar(title);

    switch (key) {
      case 'A-F':
        return char >= 'A' && char <= 'F';
      case 'G-M':
        return char >= 'G' && char <= 'M';
      case 'N-S':
        return char >= 'N' && char <= 'S';
      case 'T-Z':
        return char >= 'T' && char <= 'Z';
      case 'NUM':
      case '#':
        return char === '#';
      default:
        return false;
    }
  }

  /**
   * Computes bucket counts for each range across a catalog list.
   * @param {Array<{title: string}>} catalog
   * @returns {Record<string, number>}
   */
  function computeRangeBucketCounts(catalog) {
    const counts = {
      'ALL': 0,
      'A-F': 0,
      'G-M': 0,
      'N-S': 0,
      'T-Z': 0,
      '#': 0
    };

    if (!Array.isArray(catalog)) return counts;

    catalog.forEach(game => {
      const title = game && (game.title || game.name || '');
      counts['ALL']++;

      const ch = getLeadingChar(title);
      if (ch >= 'A' && ch <= 'F') {
        counts['A-F']++;
      } else if (ch >= 'G' && ch <= 'M') {
        counts['G-M']++;
      } else if (ch >= 'N' && ch <= 'S') {
        counts['N-S']++;
      } else if (ch >= 'T' && ch <= 'Z') {
        counts['T-Z']++;
      } else {
        counts['#']++;
      }
    });

    return counts;
  }

  class AlphaRangeChipsController {
    constructor(container, options = {}) {
      this.container = container || null;
      this.onRangeSelect = typeof options.onRangeSelect === 'function' ? options.onRangeSelect : null;
      this.activeRange = options.initialRange || 'ALL';
      this.catalog = Array.isArray(options.catalog) ? options.catalog : [];
      this.chipButtons = new Map();
      this.element = null;
    }

    render(catalog) {
      if (Array.isArray(catalog)) {
        this.catalog = catalog;
      }
      if (!this.container) return null;

      const counts = computeRangeBucketCounts(this.catalog);

      if (!this.element) {
        this.element = document.createElement('div');
        this.element.className = 'alpha-range-chips-bar';
        this.container.appendChild(this.element);
      }

      this.element.innerHTML = '';
      this.chipButtons.clear();

      const ranges = [
        { key: 'ALL', label: 'All' },
        { key: 'A-F', label: 'A - F' },
        { key: 'G-M', label: 'G - M' },
        { key: 'N-S', label: 'N - S' },
        { key: 'T-Z', label: 'T - Z' },
        { key: '#', label: '#' }
      ];

      ranges.forEach(({ key, label }) => {
        const count = counts[key] || 0;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `alpha-range-chip ${this.activeRange === key ? 'is-active' : ''} ${count === 0 && key !== 'ALL' ? 'is-disabled' : ''}`;
        chip.setAttribute('data-range', key);
        chip.innerHTML = `<span class="chip-label">${label}</span> <span class="chip-count">${count}</span>`;

        chip.addEventListener('click', () => this.selectRange(key));
        this.element.appendChild(chip);
        this.chipButtons.set(key, chip);
      });

      return this.element;
    }

    selectRange(rangeKey) {
      this.activeRange = rangeKey;
      this.chipButtons.forEach((btn, key) => {
        btn.classList.toggle('is-active', key === rangeKey);
      });

      if (this.onRangeSelect) {
        this.onRangeSelect(rangeKey);
      }
    }

    destroy() {
      if (this.element && this.element.parentNode) {
        this.element.parentNode.removeChild(this.element);
      }
      this.element = null;
      this.chipButtons.clear();
    }
  }

  return {
    RANGE_KEYS,
    getLeadingChar,
    matchesAlphaRange,
    computeRangeBucketCounts,
    AlphaRangeChipsController
  };
}));

/* Issue #4360: Safe HTML Escaping Utility (XSS Defense) */
(function initEscapeHelper_4360() {
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  if (typeof globalThis !== "undefined") globalThis.__avEscapeHtml_4360 = escapeHtml;
})();

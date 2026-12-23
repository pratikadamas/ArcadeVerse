/**
 * Active Theme CSS Variables Snippet Copy Tool
 * Extracts active ArcadeVerse theme CSS tokens (--bg-*, --accent-*, --text-*, --card-*)
 * and formats clean :root { ... } snippets with clipboard copy + textarea fallback.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ThemeCssExport = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const TARGET_PREFIXES = ['--bg-', '--accent-', '--text-', '--card-', '--primary-', '--secondary-', '--border-'];

  /**
   * Filters property keys that match ArcadeVerse theme tokens.
   * @param {string} prop
   * @returns {boolean}
   */
  function isThemeProperty(prop) {
    if (typeof prop !== 'string' || !prop.startsWith('--')) return false;
    return TARGET_PREFIXES.some(prefix => prop.startsWith(prefix));
  }

  /**
   * Formats a dictionary of CSS properties into a clean `:root { ... }` block.
   * @param {Record<string, string>} properties
   * @param {string} [themeName]
   * @returns {string}
   */
  function formatCssSnippet(properties, themeName = 'custom') {
    if (!properties || typeof properties !== 'object' || Object.keys(properties).length === 0) {
      return `/* ArcadeVerse Theme: ${themeName} */\n:root {\n  /* No custom tokens active */\n}`;
    }

    const lines = Object.keys(properties)
      .filter(isThemeProperty)
      .sort()
      .map(key => `  ${key}: ${properties[key]};`);

    if (lines.length === 0) {
      return `/* ArcadeVerse Theme: ${themeName} */\n:root {\n  /* No custom tokens active */\n}`;
    }

    return `/* ArcadeVerse Theme: ${themeName} */\n:root {\n${lines.join('\n')}\n}`;
  }

  /**
   * Reads computed CSS properties from DOM element.
   * @param {HTMLElement} [element]
   * @returns {Record<string, string>}
   */
  function extractActiveTokens(element) {
    const tokens = {};
    if (typeof window === 'undefined' || typeof document === 'undefined') return tokens;

    const targetEl = element || document.documentElement;
    const computed = window.getComputedStyle(targetEl);

    if (!computed) return tokens;

    // Check style declarations
    for (let i = 0; i < computed.length; i++) {
      const prop = computed[i];
      if (isThemeProperty(prop)) {
        const val = computed.getPropertyValue(prop).trim();
        if (val) {
          tokens[prop] = val;
        }
      }
    }

    return tokens;
  }

  /**
   * Copies text using navigator.clipboard with document.execCommand fallback.
   * @param {string} text
   * @returns {Promise<boolean>}
   */
  async function copyToClipboard(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (err) {
        // Fallback to execCommand below
      }
    }

    if (typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const success = document.execCommand('copy');
        document.body.removeChild(ta);
        return success;
      } catch (e) {
        return false;
      }
    }

    return false;
  }

  class ThemeCssExportController {
    constructor(container, options = {}) {
      this.container = container || null;
      this.themeName = options.themeName || 'Arcade Custom';
      this.element = null;
      this.copyTimeout = null;
    }

    mount(container) {
      if (container) {
        this.container = container;
      }
      if (!this.container) return null;

      const card = document.createElement('div');
      card.className = 'theme-css-export-card';
      card.innerHTML = `
        <div class="theme-css-export-header">
          <h4 class="theme-css-export-title">Active Theme CSS Tokens</h4>
          <button type="button" class="theme-css-export-btn" id="theme-btn-copy-css">
            <span class="btn-copy-text">Copy CSS Tokens</span>
          </button>
        </div>
        <textarea class="theme-css-export-preview" readonly></textarea>
        <div class="theme-css-export-hint">
          Copy this CSS :root block to your custom stylesheets or share with other players.
        </div>
      `;

      this.textarea = card.querySelector('.theme-css-export-preview');
      this.copyBtn = card.querySelector('#theme-btn-copy-css');
      this.btnText = this.copyBtn.querySelector('.btn-copy-text');

      this.copyBtn.addEventListener('click', () => this.handleCopy());

      this.container.appendChild(card);
      this.element = card;

      this.refresh();
      return card;
    }

    refresh() {
      const tokens = extractActiveTokens();
      const snippet = formatCssSnippet(tokens, this.themeName);
      if (this.textarea) {
        this.textarea.value = snippet;
      }
      return snippet;
    }

    async handleCopy() {
      const snippet = this.refresh();
      const ok = await copyToClipboard(snippet);

      if (ok && this.copyBtn) {
        this.copyBtn.classList.add('is-copied');
        if (this.btnText) this.btnText.textContent = 'Copied!';

        if (this.copyTimeout) clearTimeout(this.copyTimeout);
        this.copyTimeout = setTimeout(() => {
          this.copyBtn.classList.remove('is-copied');
          if (this.btnText) this.btnText.textContent = 'Copy CSS Tokens';
        }, 2000);
      }
    }

    destroy() {
      if (this.copyTimeout) clearTimeout(this.copyTimeout);
      if (this.element && this.element.parentNode) {
        this.element.parentNode.removeChild(this.element);
      }
      this.element = null;
    }
  }

  return {
    TARGET_PREFIXES,
    isThemeProperty,
    formatCssSnippet,
    extractActiveTokens,
    copyToClipboard,
    ThemeCssExportController
  };
}));

/* Issue #4376: Async Clipboard API Copy Utility */
(function initClipboardHelper_4376() {
  async function copyTextSafe(text) {
    const str = String(text == null ? "" : text);
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(str);
      return { ok: true, method: "clipboard-api" };
    }
    return { ok: false, method: "unavailable" };
  }
  if (typeof globalThis !== "undefined") globalThis.__avCopyTextSafe_4376 = copyTextSafe;
})();

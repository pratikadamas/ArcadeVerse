/**
 * Leaderboard Jump-to-Me Quick Lookup & Handle Highlight Pin Controller
 * Normalizes GitHub handles (stripping @ and case-insensitively), locates contributor ranks,
 * applies highlight pins, and smoothly scrolls to the target row.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LeaderboardJumpMe = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const STORAGE_KEY = 'arcadeverse_my_gh_handle';
  const HIGHLIGHT_CLASS = 'is-my-rank-highlight';

  /**
   * Normalizes a GitHub handle by trimming, stripping leading '@', and lowercasing.
   * @param {string} handle
   * @returns {string}
   */
  function normalizeHandle(handle) {
    if (typeof handle !== 'string') return '';
    return handle.trim().replace(/^@+/, '').toLowerCase();
  }

  /**
   * Finds contributor rank and entry in leaderboard items list.
   * @param {Array<{handle?: string, username?: string, name?: string}>} entries
   * @param {string} targetHandle
   * @returns {{ found: boolean, index: number, rank: number, entry: object | null }}
   */
  function findContributorRank(entries, targetHandle) {
    const cleanTarget = normalizeHandle(targetHandle);
    if (!cleanTarget || !Array.isArray(entries)) {
      return { found: false, index: -1, rank: -1, entry: null };
    }

    const idx = entries.findIndex(item => {
      if (!item) return false;
      const h = normalizeHandle(item.handle || item.username || item.name || item.github || '');
      return h === cleanTarget;
    });

    if (idx === -1) {
      return { found: false, index: -1, rank: -1, entry: null };
    }

    return {
      found: true,
      index: idx,
      rank: idx + 1,
      entry: entries[idx]
    };
  }

  class LeaderboardJumpController {
    constructor(options = {}) {
      this.storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      this.container = options.container || null;
      this.entries = Array.isArray(options.entries) ? options.entries : [];
      this.savedHandle = this.loadSavedHandle();
      this.element = null;
    }

    loadSavedHandle() {
      if (!this.storage) return '';
      return normalizeHandle(this.storage.getItem(STORAGE_KEY) || '');
    }

    saveHandle(handle) {
      const clean = normalizeHandle(handle);
      this.savedHandle = clean;
      if (this.storage) {
        if (clean) {
          this.storage.setItem(STORAGE_KEY, clean);
        } else {
          this.storage.removeItem(STORAGE_KEY);
        }
      }
      return clean;
    }

    render(container) {
      if (container) {
        this.container = container;
      }
      if (!this.container) return null;

      const bar = document.createElement('div');
      bar.className = 'leaderboard-jump-me-wrapper';
      bar.innerHTML = `
        <div class="leaderboard-jump-me-bar">
          <input type="text" class="leaderboard-jump-me-input" placeholder="Your GitHub handle (e.g. octocat)" value="${this.savedHandle}" />
          <button type="button" class="leaderboard-jump-me-btn">Jump to My Rank</button>
        </div>
        <div class="leaderboard-jump-me-notice">Handle not found in current leaderboard standings.</div>
      `;

      this.inputEl = bar.querySelector('.leaderboard-jump-me-input');
      this.btnEl = bar.querySelector('.leaderboard-jump-me-btn');
      this.noticeEl = bar.querySelector('.leaderboard-jump-me-notice');

      this.btnEl.addEventListener('click', () => this.handleJump());
      this.inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') this.handleJump();
      });

      this.container.appendChild(bar);
      this.element = bar;

      if (this.savedHandle) {
        this.applyHighlight(this.savedHandle, false);
      }

      return bar;
    }

    applyHighlight(handle, shouldScroll = true) {
      const clean = normalizeHandle(handle);
      if (!clean) return null;

      this.saveHandle(clean);
      const res = findContributorRank(this.entries, clean);

      // Clear any prior highlight classes
      if (typeof document !== 'undefined') {
        const prior = document.querySelectorAll(`.${HIGHLIGHT_CLASS}`);
        for (let i = 0; i < prior.length; i++) {
          prior[i].classList.remove(HIGHLIGHT_CLASS);
        }
      }

      if (!res.found) {
        if (this.noticeEl) {
          this.noticeEl.textContent = `Handle '@${clean}' not found on leaderboard yet.`;
          this.noticeEl.classList.add('is-visible');
        }
        return res;
      }

      if (this.noticeEl) {
        this.noticeEl.classList.remove('is-visible');
      }

      // Find matched DOM element in leaderboard table/list
      if (typeof document !== 'undefined') {
        const row = document.querySelector(`[data-handle="${clean}"], [data-contributor="${clean}"]`);
        if (row) {
          row.classList.add(HIGHLIGHT_CLASS);
          if (shouldScroll && typeof row.scrollIntoView === 'function') {
            row.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }
        }
      }

      return res;
    }

    handleJump() {
      const val = this.inputEl ? this.inputEl.value : this.savedHandle;
      return this.applyHighlight(val, true);
    }

    destroy() {
      if (this.element && this.element.parentNode) {
        this.element.parentNode.removeChild(this.element);
      }
      this.element = null;
    }
  }

  return {
    STORAGE_KEY,
    HIGHLIGHT_CLASS,
    normalizeHandle,
    findContributorRank,
    LeaderboardJumpController
  };
}));

/* Issue #4366: Safe HTML Escaping Utility (XSS Defense) */
(function initEscapeHelper_4366() {
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  if (typeof globalThis !== "undefined") globalThis.__avEscapeHtml_4366 = escapeHtml;
})();

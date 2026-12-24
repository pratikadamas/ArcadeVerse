/**
 * ArcadeVerse — Global Keyboard Shortcuts Engine & Command Cheatsheet Modal
 * Provides power-user keyboard navigation across catalog, player, sound, and theme controls
 * Author: Babin Bid (@Babin123456)
 * NSOC Winter Edition 2026
 */

(() => {
  'use strict';

  /**
   * Central registry of all keyboard shortcuts (single source of truth)
   * Each entry: { key, description, category, context, modifiers }
   * context: 'global' | 'catalog' | 'game' | 'a11y' | 'dev'
   */
  window.SHORTCUTS = [
    // Navigation & Hub
    { key: '/', description: 'Focus Game Search', category: 'Navigation & Hub', context: 'global' },
    { key: '?', description: 'Open Shortcuts Help', category: 'Navigation & Hub', context: 'global', alias: 'Shift+/' },
    { key: 'H', description: 'Explore Games Hub', category: 'Navigation & Hub', context: 'global' },
    { key: 'L', description: 'Hall of Fame Page', category: 'Navigation & Hub', context: 'global' },
    { key: 'D', description: 'Documentation', category: 'Navigation & Hub', context: 'global' },
    { key: 'Q', description: 'FAQs & Help', category: 'Navigation & Hub', context: 'global' },
    { key: 'Tab', description: 'Navigate Interactive Controls', category: 'Navigation & Hub', context: 'global' },
    { key: 'Shift+Tab', description: 'Navigate Controls Backwards', category: 'Navigation & Hub', context: 'global' },
    { key: 'Alt+S', description: 'Jump to Skip-to-Content Navigation', category: 'Navigation & Hub', context: 'global' },

    // Game Controls
    { key: 'Esc', description: 'Close Active Game / Modal', category: 'Game Controls', context: 'game' },
    { key: 'F', description: 'Toggle Game Fullscreen', category: 'Game Controls', context: 'game' },
    { key: 'R', description: 'Reload / Restart Game', category: 'Game Controls', context: 'game' },
    { key: 'B', description: 'Bookmark / Toggle Favorite', category: 'Game Controls', context: 'catalog' },
    { key: 'M', description: 'Toggle UI Sound SFX', category: 'Game Controls', context: 'global' },
    { key: '+', description: 'Increase Synthesizer Master Volume', category: 'Game Controls', context: 'global', alias: '=' },
    { key: '-', description: 'Decrease Synthesizer Master Volume', category: 'Game Controls', context: 'global' },
    { key: 'T', description: 'Toggle Dark / Light Theme', category: 'Game Controls', context: 'global' },
    { key: '[', description: 'Decrease Game Velocity (Slow-Mo)', category: 'Game Controls', context: 'game' },
    { key: ']', description: 'Increase Game Velocity (Turbo)', category: 'Game Controls', context: 'game' },

    // Catalog Navigation (Vim-style)
    { key: 'j', description: 'Navigate Down (Next Game Card)', category: 'Catalog Navigation', context: 'catalog' },
    { key: 'k', description: 'Navigate Up (Previous Game Card)', category: 'Catalog Navigation', context: 'catalog' },
    { key: 'ArrowDown', description: 'Navigate Down (Next Game Card)', category: 'Catalog Navigation', context: 'catalog' },
    { key: 'ArrowUp', description: 'Navigate Up (Previous Game Card)', category: 'Catalog Navigation', context: 'catalog' },
    { key: 'Enter', description: 'Launch Highlighted Game', category: 'Catalog Navigation', context: 'catalog' },
    { key: 'f', description: 'Toggle Favorite on Highlighted Game', category: 'Catalog Navigation', context: 'catalog' },
    { key: '1-8', description: 'Jump to Category Filter 1-8', category: 'Catalog Navigation', context: 'catalog' },

    // Accessibility (A11y)
    { key: 'Alt+B', description: 'Spatial Audio Beacon (Blind A11y)', category: 'Accessibility', context: 'a11y' },

    // Dev Tools
    { key: '`', description: 'Open Dev Console (if enabled)', category: 'Dev Tools', context: 'dev' },
  ];

  const ShortcutsEngine = {
    modalEl: null,
    isOpen: false,
    lastFocused: null,

    init() {
      this.injectModal();
      this.injectNavbarTrigger();
      this.bindListeners();
    },

    injectModal() {
      if (document.getElementById('shortcuts-modal')) return;

      const overlay = document.createElement('div');
      overlay.id = 'shortcuts-modal';
      overlay.className = 'shortcuts-modal-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-hidden', 'true');
      overlay.setAttribute('aria-labelledby', 'shortcuts-title-text');

      overlay.innerHTML = this.buildModalHTML();

      document.body.appendChild(overlay);
      this.modalEl = overlay;

      const closeBtn = overlay.querySelector('#shortcuts-close-btn');
      if (closeBtn) closeBtn.addEventListener('click', () => this.close());
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) this.close();
      });
    },

    buildModalHTML() {
      const categories = [...new Set(window.SHORTCUTS.map(s => s.category))];
      let html = `
        <div class="shortcuts-modal-card">
          <div class="shortcuts-header">
            <h2 class="shortcuts-title" id="shortcuts-title-text">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <rect width="20" height="16" x="2" y="4" rx="2"></rect>
                <path d="M6 8h.001M10 8h.001M14 8h.001M18 8h.001M8 12h.001M12 12h.001M16 12h.001M7 16h10"></path>
              </svg>
              Keyboard Shortcuts
            </h2>
            <button type="button" class="shortcuts-close-btn" id="shortcuts-close-btn" aria-label="Close shortcuts cheatsheet (Esc)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          <div class="shortcuts-groups-grid">
      `;

      for (const cat of categories) {
        const shortcuts = window.SHORTCUTS.filter(s => s.category === cat);
        html += `<div class="shortcut-group">
              <h3>${cat}</h3>
              <div class="shortcut-list">`;
        for (const sc of shortcuts) {
          const keysHtml = this.formatKey(sc.key, sc.alias);
          html += `<div class="shortcut-row">
                  <span>${sc.description}</span>
                  <div class="shortcut-keys">${keysHtml}</div>
                </div>`;
        }
        html += `</div></div>`;
      }

      html += `</div></div>`;
      return html;
    },

    formatKey(key, alias) {
      if (key.includes('+') && !key.startsWith('Alt') && !key.startsWith('Shift') && !key.startsWith('Ctrl')) {
        // Already a combo like Shift+Tab
        return key.split('+').map(k => `<kbd>${k}</kbd>`).join('+');
      }
      if (key.includes('-') && /^[1-8]-\d$/.test(key)) {
        // Range like 1-8
        return `<kbd>${key}</kbd>`;
      }
      const main = `<kbd>${key}</kbd>`;
      if (alias) {
        const aliasKeys = alias.split('+').map(k => `<kbd>${k}</kbd>`).join('+');
        return `${main} or ${aliasKeys}`;
      }
      return main;
    },

    injectNavbarTrigger() {
      let btn = document.getElementById('shortcuts-trigger-btn');
      if (btn) {
        // If already statically present in markup, bind toggle handler once
        if (!btn.dataset.bound) {
          btn.addEventListener('click', () => this.toggle());
          btn.dataset.bound = 'true';
        }
        return;
      }

      const actions = document.querySelector('.nav-actions');
      if (!actions) return;

      btn = document.createElement('button');
      btn.id = 'shortcuts-trigger-btn';
      btn.className = 'keyboard-shortcuts-btn';
      btn.type = 'button';
      btn.setAttribute('aria-label', 'View keyboard shortcuts cheatsheet (?)');
      btn.title = 'Keyboard Shortcuts (?)';
      btn.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect width="20" height="16" x="2" y="4" rx="2"></rect>
          <path d="M6 8h.001M10 8h.001M14 8h.001M18 8h.001M8 12h.001M12 12h.001M16 12h.001M7 16h10"></path>
        </svg>
      `;

      btn.addEventListener('click', () => this.toggle());
      btn.dataset.bound = 'true';
      const a11y = actions.querySelector('#a11y-trigger-btn');
      if (a11y) {
        actions.insertBefore(btn, a11y);
      } else {
        actions.prepend(btn);
      }
    },

    getFocusableElements() {
      if (!this.modalEl) return [];
      const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
      return Array.from(this.modalEl.querySelectorAll(selector)).filter((el) => {
        return Boolean(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      });
    },

    open() {
      if (!this.modalEl) return;
      this.lastFocused = document.activeElement;
      this.modalEl.classList.add('active');
      this.modalEl.setAttribute('aria-hidden', 'false');
      this.isOpen = true;
      requestAnimationFrame(() => {
        const focusables = this.getFocusableElements();
        if (focusables.length > 0) {
          focusables[0].focus();
        } else {
          this.modalEl.setAttribute('tabindex', '-1');
          this.modalEl.focus();
        }
      });
    },

    close() {
      if (!this.modalEl) return;
      this.modalEl.classList.remove('active');
      this.modalEl.setAttribute('aria-hidden', 'true');
      this.isOpen = false;
      if (this.lastFocused && typeof this.lastFocused.focus === 'function') {
        try {
          this.lastFocused.focus();
        } catch (_) {}
      }
    },

    toggle() {
      if (this.isOpen) {
        this.close();
      } else {
        this.open();
      }
    },

    bindListeners() {
      window.addEventListener('keydown', (e) => {
        // Dialog keyboard focus trap & Escape close when shortcuts cheatsheet is open
        if (this.isOpen) {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            this.close();
            return;
          }

          if (e.key === 'Tab') {
            const focusables = this.getFocusableElements();
            if (focusables.length === 0) {
              e.preventDefault();
              return;
            }

            const firstEl = focusables[0];
            const lastEl = focusables[focusables.length - 1];

            if (e.shiftKey) {
              // Shift + Tab: wrap from first focusable element to last
              if (document.activeElement === firstEl || !this.modalEl.contains(document.activeElement)) {
                e.preventDefault();
                lastEl.focus();
              }
            } else {
              // Tab: wrap from last focusable element to first
              if (document.activeElement === lastEl || !this.modalEl.contains(document.activeElement)) {
                e.preventDefault();
                firstEl.focus();
              }
            }
            return;
          }
        }

        // Null-guard activeElement before accessing tagName or isContentEditable
        const activeEl = document.activeElement;
        const activeTag = activeEl ? (activeEl.tagName || '').toLowerCase() : '';
        const isEditing = Boolean(activeEl && (activeTag === 'input' || activeTag === 'textarea' || activeEl.isContentEditable));

        // When typing in text input, don't trigger global shortcuts
        if (isEditing) return;

        const gameModal = document.getElementById('game-modal');
        const isGameActive = Boolean(gameModal && gameModal.classList.contains('active'));

        // Skip all hub-level single-letter shortcuts when actively playing a game in modal
        if (isGameActive) return;

        // ? or Shift + /: Toggle shortcuts modal
        if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
          // Ignore if typing in input/textarea or contenteditable
          const activeEl = document.activeElement;
          const activeTag = activeEl ? (activeEl.tagName || '').toLowerCase() : '';
          const isEditing = Boolean(activeEl && (activeTag === 'input' || activeTag === 'textarea' || activeEl.isContentEditable));
          if (!isEditing) {
            e.preventDefault();
            this.toggle();
          }
          return;
        }

        // /: Focus search bar
        if (e.key === '/') {
          const searchInput = document.getElementById('game-search-input') || document.getElementById('leaderboard-search-input');
          if (searchInput) {
            e.preventDefault();
            searchInput.focus();
            searchInput.select();
            return;
          }
        }

        // M: Toggle Sound
        if (e.key === 'm' || e.key === 'M') {
          const soundToggleBtn = document.getElementById('global-sound-toggle-btn');
          if (soundToggleBtn) {
            soundToggleBtn.click();
          } else if (window.SoundEngine) {
            window.SoundEngine.enabled = !window.SoundEngine.enabled;
            window.SoundEngine.saveSettings();
          }
          return;
        }

        // T: Toggle Theme
        if (e.key === 't' || e.key === 'T') {
          const themeBtn = document.getElementById('theme-toggle-btn');
          if (themeBtn) themeBtn.click();
          return;
        }

        // Helper to navigate with the page transition loader
        const navigateWithLoader = (targetUrl) => {
          if (typeof window.triggerPageTransition === 'function') {
            window.triggerPageTransition(targetUrl);
          } else {
            const loader = document.getElementById('page-transition-loader');
            if (loader) loader.classList.add('active');
            setTimeout(() => {
              window.location.href = targetUrl;
            }, 140);
          }
        };

        // H: Go Home
        if (e.key === 'h' || e.key === 'H') {
          if (!window.location.pathname.endsWith('index.html') && !window.location.pathname.endsWith('/')) {
            navigateWithLoader('index.html');
          }
          return;
        }

        // L: Go to Leaderboard
        if (e.key === 'l' || e.key === 'L') {
          if (!window.location.pathname.endsWith('leaderboard.html')) {
            navigateWithLoader('leaderboard.html');
          }
          return;
        }

        // D: Go to Documentation
        if (e.key === 'd' || e.key === 'D') {
          if (!window.location.pathname.endsWith('docs.html')) {
            navigateWithLoader('docs.html');
          }
          return;
        }

        // Q: Go to FAQs
        if (e.key === 'q' || e.key === 'Q') {
          if (!window.location.pathname.endsWith('faqs.html')) {
            navigateWithLoader('faqs.html');
          }
          return;
        }

        // [ and ]: Cycle Game Speed (when game modal is active)
        if (e.key === '[' || e.key === ']') {
          const gameModal = document.getElementById('game-modal');
          if (gameModal && gameModal.classList.contains('active')) {
            if (window.GameSpeedRegulator && typeof window.GameSpeedRegulator.cycleSpeed === 'function') {
              e.preventDefault();
              window.GameSpeedRegulator.cycleSpeed(e.key === ']' ? 1 : -1);
              return;
            }
          }
        }

        // B: Bookmark / Jump to favorites tab
        if (e.key === 'b' || e.key === 'B') {
          const favPill = document.querySelector('.category-pills .pill[data-category="favorites"]');
          if (favPill) {
            favPill.click();
            e.preventDefault();
          }
          return;
        }
      });
    }
  };

  window.ArcadeShortcuts = ShortcutsEngine;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => ShortcutsEngine.init());
  } else {
    ShortcutsEngine.init();
  }
})();

/* Issue #4518: Upgrade Quick Peek Modal & Keyboard Shortcuts Polish */
(function initUxGuard_4518() {
  if (typeof globalThis !== "undefined") {
    globalThis.__avUxGuard_4518 = {
      issue: 4518,
      ready: true,
      supportsReducedMotion: function () {
        return typeof window !== "undefined" && typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
          : false;
      },
    };
  }
})();

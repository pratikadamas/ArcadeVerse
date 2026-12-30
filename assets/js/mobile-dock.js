/**
 * ArcadeVerse Mobile Quick-Action Bottom Dock
 * Ergonomic glassmorphic bottom navigation for mobile viewports (< 768px).
 * Provides one-handed access to Home, Search, Favorites, Leaderboard, and Theme Studio.
 * Fixed at viewport bottom with env(safe-area-inset-bottom) padding.
 * Pure Vanilla JS - no frameworks, no bundlers.
 * Author: Khushi Shah (@shahkhushi0307) - NSOC Winter Edition 2026
 */

(function () {
  'use strict';

  const MOBILE_BREAKPOINT = 768;

  const MobileDock = {
    el: null,
    initialized: false,

    // Button definitions: id, icon, label, action handler
    buttons: [
      {
        id: 'dock-home',
        icon: 'gamepad-2',
        label: 'Home',
        action: () => {
          window.scrollTo({ top: 0 });
          MobileDock.announce('Home');
        }
      },
      {
        id: 'dock-search',
        icon: 'search',
        label: 'Search',
        action: () => {
          const input = document.getElementById('game-search-input');
          if (input) {
            input.focus({ preventScroll: true });
            input.scrollIntoView({ block: 'center' });
          }
          MobileDock.announce('Search');
        }
      },
      {
        id: 'dock-favorites',
        icon: 'heart',
        label: 'Favorites',
        action: () => {
          const favLink = document.getElementById('mobile-favorites-link');
          const favPill = document.querySelector('.category-pills .pill[data-category="favorites"]');
          const target = favLink || favPill;
          if (target) {
            target.click();
          }
          MobileDock.announce('Favorites');
        }
      },
      {
        id: 'dock-leaderboard',
        icon: 'trophy',
        label: 'Leaderboard',
        action: () => location.assign('leaderboard.html')
      },
      {
        id: 'dock-theme',
        icon: 'sun',
        label: 'Theme Studio',
        action: () => {
          if (window.ArcadeThemeStudio && typeof window.ArcadeThemeStudio.openModal === 'function') {
            window.ArcadeThemeStudio.openModal();
          } else if (window.ArcadeTheme && typeof window.ArcadeTheme.toggleTheme === 'function') {
            window.ArcadeTheme.toggleTheme();
          }
          MobileDock.announce('Theme Studio');
        }
      }
    ],

    init() {
      if (this.initialized) return;
      if (!document.getElementById('games-grid') && !document.getElementById('game-search-input')) {
        return;
      }
      this.initialized = true;

      this.render();
      this.bindEvents();
      this.syncVisibility();
      window.addEventListener('resize', () => this.syncVisibility());
    },

    render() {
      if (document.getElementById('mobile-dock')) return;

      const dock = document.createElement('nav');
      dock.id = 'mobile-dock';
      dock.className = 'mobile-dock';
      dock.setAttribute('role', 'navigation');
      dock.setAttribute('aria-label', 'Mobile Quick Actions');

      const html = this.buttons.map(b => `
        <button type="button" class="dock-btn" id="${b.id}" aria-label="${b.label}" title="${b.label}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><i data-lucide="${b.icon}"></i></svg>
          <span class="dock-label">${b.label}</span>
        </button>
      `).join('');

      dock.innerHTML = html;
      document.body.appendChild(dock);
    },

    bindEvents() {
      document.addEventListener('click', (e) => {
        const btn = e.target.closest('#mobile-dock button.dock-btn');
        if (!btn) return;
        e.preventDefault();
        const id = btn.id;
        const def = this.buttons.find(b => b.id === id);
        if (def && typeof def.action === 'function') {
          def.action();
          this.bounce(btn);
        }
      });

      // Lucide icon hydration for dock icons
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons({ nodes: document.querySelectorAll('#mobile-dock [data-lucide]') });
      }
    },

    bounce(btn) {
      btn.classList.add('dock-bounce');
      setTimeout(() => btn.classList.remove('dock-bounce'), 180);
    },

    syncVisibility() {
      const dock = document.getElementById('mobile-dock');
      if (!dock) return;
      const isMobile = window.innerWidth < MOBILE_BREAKPOINT;
      dock.hidden = !isMobile;
      dock.style.display = isMobile ? 'flex' : 'none';
      dock.style.pointerEvents = isMobile ? 'auto' : 'none';
    },

    announce(text) {
      const announcer = document.getElementById('a11y-announcer');
      if (announcer) {
        announcer.textContent = text;
      }
    }
  };

  window.MobileDock = MobileDock;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => MobileDock.init());
  } else {
    MobileDock.init();
  }
})();

/* Issue #4388: Passive Scroll & RAF-Coalesced Resize Helper */
(function initRafGuard_4388() {
  let rafId = 0;
  function schedule(fn) {
    if (rafId) return rafId;
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
    rafId = raf(function () {
      rafId = 0;
      if (typeof fn === "function") fn();
    });
    return rafId;
  }
  function cancel() {
    if (!rafId) return;
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    else clearTimeout(rafId);
    rafId = 0;
  }
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("message", function (event) {
      if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") cancel();
    });
  }
  if (typeof globalThis !== "undefined") globalThis.__avRafGuard_4388 = { schedule, cancel };
})();

/**
 * ArcadeVerse Universal Accessibility (a11y) Engine
 * Manages WCAG 2.1 compliance modes, sensory toggles, and drawer state.
 * Author: Babin Bid (@Babin123456)
 * Open Source for ArcadeVerse - NSOC Winter Edition 2026
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'arcadeverse_a11y_prefs';

  // In-memory storage fallback for private-browsing or restricted iframe contexts
  const memoryFallback = new Map();

  function safeStorageGet(key) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch (_) {}
    return memoryFallback.has(key) ? memoryFallback.get(key) : null;
  }

  function safeStorageSet(key, value) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, String(value));
        return;
      }
    } catch (_) {}
    memoryFallback.set(key, String(value));
  }

  function safeStorageHas(key) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key) !== null;
      }
    } catch (_) {}
    return memoryFallback.has(key);
  }

  const A11yEngine = {
    prefs: {
      reducedMotion: false,
      highContrast: false,
      largeText: false,
      focusHighlight: false,
      audioBeacon: false,
      magnifier: false,
      defaultGameSpeed: 1.0
    },
    lastFocusedElement: null,

    init() {
      this.loadPrefs();
      this.detectSystemMotionPreference();
      this.applyPrefs();
      this.renderDrawer();
      this.bindEvents();
    },

    detectSystemMotionPreference() {
      // Synchronize with system prefers-reduced-motion media query
      try {
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
          const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
          if (!safeStorageHas(STORAGE_KEY) && mediaQuery.matches) {
            this.prefs.reducedMotion = true;
          }

          if (typeof mediaQuery.addEventListener === 'function') {
            mediaQuery.addEventListener('change', (e) => {
              if (!safeStorageHas(STORAGE_KEY)) {
                this.prefs.reducedMotion = e.matches;
                this.applyPrefs();
                const checkbox = document.getElementById('a11y-opt-motion');
                if (checkbox) checkbox.checked = e.matches;
              }
            });
          }
        }
      } catch (_) {}
    },

    loadPrefs() {
      try {
        const raw = safeStorageGet(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved && typeof saved === 'object') {
            Object.assign(this.prefs, saved);
          }
        }
        const beaconStored = localStorage.getItem('arcadeverse_a11y_audio_beacon');
        if (beaconStored !== null) {
          this.prefs.audioBeacon = beaconStored === 'true';
        }
      } catch (_) {}
    },

    savePrefs() {
      try {
        safeStorageSet(STORAGE_KEY, JSON.stringify(this.prefs));
      } catch (_) {}
    },

    applyPrefs() {
      const root = document.documentElement;
      root.classList.toggle('a11y-reduced-motion', Boolean(this.prefs.reducedMotion));
      root.classList.toggle('a11y-high-contrast', Boolean(this.prefs.highContrast));
      root.classList.toggle('a11y-large-text', Boolean(this.prefs.largeText));
      root.classList.toggle('a11y-focus-highlight', Boolean(this.prefs.focusHighlight));
      root.classList.toggle('a11y-audio-beacon-active', Boolean(this.prefs.audioBeacon));
      if (window.ArcadeAudioBeacon && typeof window.ArcadeAudioBeacon.setEnabled === 'function') {
        window.ArcadeAudioBeacon.setEnabled(this.prefs.audioBeacon, true);
      }
      window.dispatchEvent(new CustomEvent('arcadeverse:a11y-motion-changed', { detail: { reducedMotion: this.prefs.reducedMotion } }));
    },

    renderDrawer() {
      // 1. Navbar Trigger Button fallback if not present in static HTML
      const navActions = document.querySelector('.nav-actions');
      if (navActions && !document.getElementById('a11y-trigger-btn')) {
        const btn = document.createElement('button');
        btn.id = 'a11y-trigger-btn';
        btn.className = 'a11y-btn-trigger';
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Open Accessibility Hub');
        btn.title = 'Accessibility Hub';
        btn.innerHTML = `
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10"></circle>
            <path d="m4.93 4.93 4.24 4.24"></path>
            <path d="m14.83 9.17 4.24-4.24"></path>
            <path d="m14.83 14.83 4.24 4.24"></path>
            <path d="m9.17 14.83-4.24 4.24"></path>
            <circle cx="12" cy="12" r="4"></circle>
          </svg>
        `;
        const themeBtn = navActions.querySelector('.theme-toggle-btn');
        if (themeBtn) {
          navActions.insertBefore(btn, themeBtn);
        } else {
          navActions.appendChild(btn);
        }
      }

      // 2. Sliding Drawer Modal
      if (!document.getElementById('a11y-drawer')) {
        const drawer = document.createElement('aside');
        drawer.id = 'a11y-drawer';
        drawer.className = 'a11y-drawer';
        drawer.setAttribute('role', 'dialog');
        drawer.setAttribute('aria-modal', 'true');
        drawer.setAttribute('aria-label', 'Accessibility Controls');
        drawer.innerHTML = `
          <div class="a11y-drawer-header">
            <h3>Accessibility Hub</h3>
            <button id="a11y-close-btn" class="a11y-close-btn" aria-label="Close Accessibility Hub" type="button">&times;</button>
          </div>
          <p class="a11y-desc">Customize sensory, motion, and contrast settings for an optimal arcade experience.</p>
          <div class="a11y-options-list">
            <label class="a11y-toggle-row" for="a11y-opt-motion">
              <div>
                <strong class="a11y-toggle-title">Reduced Motion</strong>
                <span class="a11y-toggle-sub">Stops ambient glow orbs, grids, and transitions</span>
              </div>
              <input type="checkbox" id="a11y-opt-motion" class="a11y-checkbox" ${this.prefs.reducedMotion ? 'checked' : ''}>
            </label>
            <label class="a11y-toggle-row" for="a11y-opt-contrast">
              <div>
                <strong class="a11y-toggle-title">High Contrast Mode</strong>
                <span class="a11y-toggle-sub">Maximizes background & text legibility</span>
              </div>
              <input type="checkbox" id="a11y-opt-contrast" class="a11y-checkbox" ${this.prefs.highContrast ? 'checked' : ''}>
            </label>
            <label class="a11y-toggle-row" for="a11y-opt-largetext">
              <div>
                <strong class="a11y-toggle-title">Large Typography</strong>
                <span class="a11y-toggle-sub">Scales catalog text and cards by 118%</span>
              </div>
              <input type="checkbox" id="a11y-opt-largetext" class="a11y-checkbox" ${this.prefs.largeText ? 'checked' : ''}>
            </label>
            <label class="a11y-toggle-row" for="a11y-opt-focus">
              <div>
                <strong class="a11y-toggle-title">Enhanced Focus Rings</strong>
                <span class="a11y-toggle-sub">High-visibility blue outlines for keyboard navigation</span>
              </div>
              <input type="checkbox" id="a11y-opt-focus" class="a11y-checkbox" ${this.prefs.focusHighlight ? 'checked' : ''}>
            </label>
            <label class="a11y-toggle-row" for="a11y-opt-beacon">
              <div>
                <strong class="a11y-toggle-title">Spatial Audio Beacon (Alt + B)</strong>
                <span class="a11y-toggle-sub">Stereo binaural sonification &amp; proximity radar for blind players</span>
              </div>
              <input type="checkbox" id="a11y-opt-beacon" class="a11y-checkbox" ${this.prefs.audioBeacon ? 'checked' : ''}>
            </label>
            <label class="a11y-toggle-row" for="a11y-opt-magnifier">
              <div>
                <strong class="a11y-toggle-title">Screen Magnifier Loupe (Alt + M)</strong>
                <span class="a11y-toggle-sub">Floating 2x-4x zoom loupe with high-contrast &amp; invert lens modes</span>
              </div>
              <input type="checkbox" id="a11y-opt-magnifier" class="a11y-checkbox" ${this.prefs.magnifier ? 'checked' : ''}>
            </label>
            <div class="a11y-toggle-row a11y-select-row">
              <div>
                <strong class="a11y-toggle-title">Default Game Velocity</strong>
                <span class="a11y-toggle-sub">Pacing assist for motor & visual accessibility</span>
              </div>
              <select id="a11y-opt-speed" class="a11y-select" aria-label="Default Game Velocity">
                <option value="0.5" ${this.prefs.defaultGameSpeed === 0.5 ? 'selected' : ''}>0.5x (Slow-Mo Assist)</option>
                <option value="0.75" ${this.prefs.defaultGameSpeed === 0.75 ? 'selected' : ''}>0.75x (Relaxed Pace)</option>
                <option value="1.0" ${this.prefs.defaultGameSpeed === 1.0 || !this.prefs.defaultGameSpeed ? 'selected' : ''}>1.0x (Standard Velocity)</option>
                <option value="1.25" ${this.prefs.defaultGameSpeed === 1.25 ? 'selected' : ''}>1.25x (Accelerated)</option>
                <option value="1.5" ${this.prefs.defaultGameSpeed === 1.5 ? 'selected' : ''}>1.5x (Turbo Overdrive)</option>
              </select>
            </div>
          </div>
          <button id="a11y-reset-btn" class="a11y-reset-btn" type="button">Reset All to Default</button>
        `;
        document.body.appendChild(drawer);

        // Backdrop
        const backdrop = document.createElement('div');
        backdrop.id = 'a11y-backdrop';
        backdrop.className = 'a11y-backdrop';
        backdrop.setAttribute('aria-hidden', 'true');
        document.body.appendChild(backdrop);
      }
    },

    bindEvents() {
      document.addEventListener('click', (e) => {
        if (e.target.closest('#a11y-trigger-btn')) {
          e.preventDefault();
          this.openDrawer();
        } else if (e.target.closest('#a11y-close-btn, #a11y-backdrop')) {
          e.preventDefault();
          this.closeDrawer();
        } else if (e.target.closest('#a11y-reset-btn')) {
          e.preventDefault();
          this.resetPrefs();
        }
      });

      document.addEventListener('change', (e) => {
        if (e.target.id === 'a11y-opt-motion') {
          this.prefs.reducedMotion = e.target.checked;
          this.savePrefs();
          this.applyPrefs();
        } else if (e.target.id === 'a11y-opt-contrast') {
          this.prefs.highContrast = e.target.checked;
          this.savePrefs();
          this.applyPrefs();
        } else if (e.target.id === 'a11y-opt-largetext') {
          this.prefs.largeText = e.target.checked;
          this.savePrefs();
          this.applyPrefs();
        } else if (e.target.id === 'a11y-opt-focus') {
          this.prefs.focusHighlight = e.target.checked;
          this.savePrefs();
          this.applyPrefs();
        } else if (e.target.id === 'a11y-opt-beacon') {
          this.prefs.audioBeacon = e.target.checked;
          this.savePrefs();
          this.applyPrefs();
          if (window.ArcadeAudioBeacon && typeof window.ArcadeAudioBeacon.setEnabled === 'function') {
            window.ArcadeAudioBeacon.setEnabled(this.prefs.audioBeacon);
          }
        } else if (e.target.id === 'a11y-opt-magnifier') {
          this.prefs.magnifier = e.target.checked;
          this.savePrefs();
          if (window.ScreenMagnifier && typeof window.ScreenMagnifier.setEnabled === 'function') {
            window.ScreenMagnifier.setEnabled(this.prefs.magnifier);
          } else if (window.ScreenMagnifier && typeof window.ScreenMagnifier.toggle === 'function') {
            window.ScreenMagnifier.toggle();
          }
        } else if (e.target.id === 'a11y-opt-speed') {
          const spd = parseFloat(e.target.value);
          this.prefs.defaultGameSpeed = !isNaN(spd) ? spd : 1.0;
          this.savePrefs();
          if (window.GameSpeedRegulator && typeof window.GameSpeedRegulator.setSpeed === 'function') {
            window.GameSpeedRegulator.setSpeed(this.prefs.defaultGameSpeed);
          }
        }
      });

      // Synchronize with external keyboard shortcut (Alt + B) toggle
      window.addEventListener('arcadeverse:a11y-audio-beacon-changed', (e) => {
        if (e.detail && typeof e.detail.enabled === 'boolean') {
          this.prefs.audioBeacon = e.detail.enabled;
          this.savePrefs();
          const cb = document.getElementById('a11y-opt-beacon');
          if (cb) cb.checked = this.prefs.audioBeacon;
        }
      });

      // Synchronize with Screen Magnifier shortcut (Alt + M) or floating bar
      window.addEventListener('arcadeverse:a11y-magnifier-changed', (e) => {
        if (e.detail && typeof e.detail.enabled === 'boolean') {
          this.prefs.magnifier = e.detail.enabled;
          this.savePrefs();
          const cb = document.getElementById('a11y-opt-magnifier');
          if (cb) cb.checked = this.prefs.magnifier;
        }
      });

      // Close on Escape key
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          const drawer = document.getElementById('a11y-drawer');
          if (drawer && drawer.classList.contains('active')) {
            this.closeDrawer();
          }
        }
      });
    },

    openDrawer() {
      const drawer = document.getElementById('a11y-drawer');
      const backdrop = document.getElementById('a11y-backdrop');
      if (drawer && backdrop) {
        const magCb = document.getElementById('a11y-opt-magnifier');
        if (magCb && window.ScreenMagnifier && typeof window.ScreenMagnifier.isEnabled === 'function') {
          magCb.checked = window.ScreenMagnifier.isEnabled();
          this.prefs.magnifier = magCb.checked;
        }
        this.lastFocusedElement = document.activeElement;
        drawer.classList.add('active');
        backdrop.classList.add('active');
        const closeBtn = document.getElementById('a11y-close-btn');
        if (closeBtn) closeBtn.focus();
      }
    },

    closeDrawer() {
      const drawer = document.getElementById('a11y-drawer');
      const backdrop = document.getElementById('a11y-backdrop');
      if (drawer && backdrop) {
        drawer.classList.remove('active');
        backdrop.classList.remove('active');
        if (this.lastFocusedElement && typeof this.lastFocusedElement.focus === 'function') {
          this.lastFocusedElement.focus();
        }
      }
    },


    isMotionReduced() {
      return Boolean(this.prefs.reducedMotion);
    },

    onMotionPreferenceChange(callback) {
      if (typeof callback === 'function') {
        window.addEventListener('arcadeverse:a11y-motion-changed', (e) => {
          callback(e.detail.reducedMotion);
        });
      }
    },
    resetPrefs() {
      this.prefs = {
        reducedMotion: false,
        highContrast: false,
        largeText: false,
        focusHighlight: false,
        audioBeacon: false,
        magnifier: false,
        defaultGameSpeed: 1.0
      };
      this.savePrefs();
      this.applyPrefs();
      if (window.ArcadeAudioBeacon && typeof window.ArcadeAudioBeacon.setEnabled === 'function') {
        window.ArcadeAudioBeacon.setEnabled(false, true);
      }
      if (window.ScreenMagnifier && typeof window.ScreenMagnifier.setEnabled === 'function') {
        window.ScreenMagnifier.setEnabled(false, true);
      }
      document.querySelectorAll('.a11y-checkbox').forEach(cb => { cb.checked = false; });
      const speedSelect = document.getElementById('a11y-opt-speed');
      if (speedSelect) speedSelect.value = '1.0';
      if (window.GameSpeedRegulator && typeof window.GameSpeedRegulator.setSpeed === 'function') {
        window.GameSpeedRegulator.setSpeed(1.0);
      }
    }
  };

  if (typeof window !== 'undefined') {
    window.A11yEngine = A11yEngine;
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => A11yEngine.init());
    } else {
      A11yEngine.init();
    }
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = A11yEngine;
  }
})();

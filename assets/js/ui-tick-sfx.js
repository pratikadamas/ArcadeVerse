/**
 * Subtle Synthesized UI Toggle Tick Feedback Option in Preferences
 * Synthesizes a crisp 12ms filtered high-frequency micro-click via Web Audio API,
 * honors master mute and optical 40ms cooldown debounce.
 * Pure Vanilla JS, zero dependencies, zero audio assets, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.UiTickSfx = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const STORAGE_KEY = 'arcadeverse_ui_tick_sfx';
  const MIN_COOLDOWN_MS = 40;

  /**
   * Helper to evaluate whether tick can trigger given cooldown and mute status.
   * @param {number} currentTime
   * @param {number} lastTriggerTime
   * @param {boolean} isMuted
   * @param {boolean} isEnabled
   * @param {number} cooldownMs
   * @returns {boolean}
   */
  function canTriggerTick(currentTime, lastTriggerTime, isMuted, isEnabled, cooldownMs = MIN_COOLDOWN_MS) {
    if (!isEnabled || isMuted) return false;
    return (currentTime - lastTriggerTime) >= cooldownMs;
  }

  class UiTickSoundEngine {
    constructor(options = {}) {
      this.storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      this.isEnabled = this.loadPreference();
      this.isMuted = !!options.isMuted;
      this.audioCtx = null;
      this.lastTickTime = 0;
    }

    loadPreference() {
      if (!this.storage) return false; // Opt-in by default
      const val = this.storage.getItem(STORAGE_KEY);
      return val === 'true';
    }

    setPreference(enabled) {
      this.isEnabled = !!enabled;
      if (this.storage) {
        this.storage.setItem(STORAGE_KEY, this.isEnabled ? 'true' : 'false');
      }
      return this.isEnabled;
    }

    initAudioContext() {
      if (this.audioCtx) return this.audioCtx;

      const AudioContextClass = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
      return this.audioCtx;
    }

    playTick(overrideTime) {
      const now = overrideTime !== undefined ? overrideTime : (typeof performance !== 'undefined' ? performance.now() : Date.now());

      if (!canTriggerTick(now, this.lastTickTime, this.isMuted, this.isEnabled)) {
        return false;
      }

      this.lastTickTime = now;

      const ctx = this.initAudioContext();
      if (!ctx) return true; // Handled safely in non-audio headless test

      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        const startTime = ctx.currentTime;
        const duration = 0.012; // 12ms micro-tick

        // High frequency mechanical click profile
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1800, startTime);
        osc.frequency.exponentialRampToValueAtTime(300, startTime + duration);

        filter.type = 'highpass';
        filter.frequency.setValueAtTime(800, startTime);

        gain.gain.setValueAtTime(0.15, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start(startTime);
        osc.stop(startTime + duration + 0.005);
        return true;
      } catch (err) {
        return false;
      }
    }

    bindInteractiveClicks(rootElement) {
      if (!rootElement || typeof rootElement.addEventListener !== 'function') return;

      rootElement.addEventListener('click', (e) => {
        const target = e.target;
        if (!target) return;

        const isInteractive = target.matches('input[type="checkbox"], input[type="radio"], button, .filter-chip, .toggle-btn');
        if (isInteractive) {
          this.playTick();
        }
      });
    }

    destroy() {
      if (this.audioCtx && typeof this.audioCtx.close === 'function') {
        this.audioCtx.close();
      }
      this.audioCtx = null;
    }
  }

  return {
    STORAGE_KEY,
    MIN_COOLDOWN_MS,
    canTriggerTick,
    UiTickSoundEngine
  };
}));

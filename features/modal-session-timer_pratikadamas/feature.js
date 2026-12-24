/**
 * ArcadeVerse - Game Modal Elapsed Session Timer Pill
 * Architectural Implementation for Issue #1626
 *
 * - ModalSessionTimer with start(), pause(), resume(), reset(), formatElapsed(ms),
 *   and automatic document.visibilityState === 'hidden' pause/resume handling.
 * - Cleans up setInterval and event listeners on modal close with zero memory leaks.
 * - 100% Pure Vanilla JS; zero external libraries, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeModalSessionTimer = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  /**
   * Formats elapsed milliseconds as MM:SS or H:MM:SS when >= 1 hour.
   */
  function formatElapsed(ms) {
    var totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
    var hours = Math.floor(totalSec / 3600);
    var mins = Math.floor((totalSec % 3600) / 60);
    var secs = totalSec % 60;
    if (hours > 0) {
      return hours + ':' + pad2(mins) + ':' + pad2(secs);
    }
    return pad2(mins) + ':' + pad2(secs);
  }

  function ModalSessionTimer(options) {
    var opts = options || {};
    this._now = typeof opts.now === 'function' ? opts.now : function () { return Date.now(); };
    this._onTick = typeof opts.onTick === 'function' ? opts.onTick : null;
    this._doc = opts.document || (typeof document !== 'undefined' ? document : null);
    this._intervalMs = opts.intervalMs || 250;

    this._running = false;
    this._paused = false;
    this._pausedByVisibility = false;
    this._accumulatedMs = 0;
    this._startedAt = 0;
    this._intervalId = null;
    this._boundVisHandler = null;
  }

  ModalSessionTimer.prototype.getElapsedMs = function () {
    if (!this._running || this._paused) {
      return this._accumulatedMs;
    }
    return this._accumulatedMs + Math.max(0, this._now() - this._startedAt);
  };

  ModalSessionTimer.prototype.isPaused = function () {
    return this._paused;
  };

  ModalSessionTimer.prototype.isRunning = function () {
    return this._running;
  };

  ModalSessionTimer.prototype._emitTick = function () {
    if (this._onTick) {
      this._onTick(this.getElapsedMs(), this._paused);
    }
  };

  ModalSessionTimer.prototype._attachVisibilityListener = function () {
    if (!this._doc || typeof this._doc.addEventListener !== 'function' || this._boundVisHandler) {
      return;
    }
    var self = this;
    this._boundVisHandler = function () {
      self.handleVisibilityChange(self._doc.visibilityState);
    };
    this._doc.addEventListener('visibilitychange', this._boundVisHandler);
  };

  ModalSessionTimer.prototype._detachVisibilityListener = function () {
    if (this._doc && typeof this._doc.removeEventListener === 'function' && this._boundVisHandler) {
      this._doc.removeEventListener('visibilitychange', this._boundVisHandler);
      this._boundVisHandler = null;
    }
  };

  ModalSessionTimer.prototype.handleVisibilityChange = function (visibilityState) {
    if (!this._running) return;
    if (visibilityState === 'hidden') {
      if (!this._paused) {
        this._pausedByVisibility = true;
        this.pause();
      }
    } else if (visibilityState === 'visible') {
      if (this._paused && this._pausedByVisibility) {
        this._pausedByVisibility = false;
        this.resume();
      }
    }
  };

  ModalSessionTimer.prototype.start = function () {
    this.reset();
    this._running = true;
    this._paused = false;
    this._pausedByVisibility = false;
    this._startedAt = this._now();

    if (this._doc && this._doc.visibilityState === 'hidden') {
      this._paused = true;
      this._pausedByVisibility = true;
    }

    this._attachVisibilityListener();

    var self = this;
    if (typeof setInterval === 'function' && !this._intervalId) {
      this._intervalId = setInterval(function () {
        self._emitTick();
      }, this._intervalMs);
    }
    this._emitTick();
  };

  ModalSessionTimer.prototype.pause = function () {
    if (!this._running || this._paused) return;
    this._accumulatedMs += Math.max(0, this._now() - this._startedAt);
    this._paused = true;
    this._emitTick();
  };

  ModalSessionTimer.prototype.resume = function () {
    if (!this._running || !this._paused) return;
    this._paused = false;
    this._startedAt = this._now();
    this._emitTick();
  };

  ModalSessionTimer.prototype.reset = function () {
    if (this._intervalId && typeof clearInterval === 'function') {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
    this._detachVisibilityListener();
    this._running = false;
    this._paused = false;
    this._pausedByVisibility = false;
    this._accumulatedMs = 0;
    this._startedAt = 0;
    this._emitTick();
  };

  function mountModalSessionTimer() {
    if (typeof document === 'undefined') return null;
    var modal = document.getElementById('game-modal');
    if (!modal) return null;

    var controls = modal.querySelector('.modal-controls');
    if (!controls) return null;

    var pill = document.getElementById('modal-session-timer-pill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'modal-session-timer-pill';
      pill.className = 'modal-session-timer-pill';
      pill.setAttribute('aria-live', 'off');
      pill.setAttribute('title', 'Session Playtime');
      pill.innerHTML =
        '<span class="modal-session-timer-dot" aria-hidden="true"></span>' +
        '<span class="modal-session-timer-value">00:00</span>' +
        '<span class="modal-session-timer-state">Paused</span>';
      controls.prepend(pill);
    }

    var valEl = pill.querySelector('.modal-session-timer-value');
    var timer = new ModalSessionTimer({
      onTick: function (ms, paused) {
        if (valEl) valEl.textContent = formatElapsed(ms);
        if (paused) pill.classList.add('is-paused');
        else pill.classList.remove('is-paused');
      }
    });

    function syncModalState() {
      var isOpen =
        modal.getAttribute('aria-hidden') === 'false' ||
        modal.classList.contains('active') ||
        modal.classList.contains('open');
      if (isOpen && !timer.isRunning()) {
        timer.start();
      } else if (!isOpen && timer.isRunning()) {
        timer.reset();
      }
    }

    if (typeof MutationObserver === 'function') {
      var observer = new MutationObserver(syncModalState);
      observer.observe(modal, { attributes: true, attributeFilter: ['aria-hidden', 'class'] });
    }
    syncModalState();

    return timer;
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountModalSessionTimer);
    } else {
      mountModalSessionTimer();
    }
  }

  return {
    formatElapsed: formatElapsed,
    ModalSessionTimer: ModalSessionTimer,
    mountModalSessionTimer: mountModalSessionTimer
  };
});

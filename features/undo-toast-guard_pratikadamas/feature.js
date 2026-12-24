/**
 * ArcadeVerse - Undo Toast Guard for Destructive Favorites & History Clears
 * Architectural Implementation for Issue #1637
 *
 * - UndoToastGuard.scheduleAction({ label, snapshot, onCommit, onUndo, durationMs = 5000 }).
 * - Defers irreversible storage wipes with a deep-cloned snapshot rollback on Undo,
 *   flushes pending commits on overlapping actions or page unload.
 * - 100% Pure Vanilla JS; zero dependencies, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUndoToastGuard = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function deepClone(val) {
    if (val === null || typeof val !== 'object') return val;
    if (typeof structuredClone === 'function') {
      try {
        return structuredClone(val);
      } catch (e) {
        // Fallback below
      }
    }
    try {
      return JSON.parse(JSON.stringify(val));
    } catch (err) {
      if (Array.isArray(val)) return val.slice();
      return Object.assign({}, val);
    }
  }

  function UndoToastGuardController(options) {
    var opts = options || {};
    this._doc = opts.document || (typeof document !== 'undefined' ? document : null);
    this._win = opts.window || (typeof window !== 'undefined' ? window : null);
    this._setTimer = opts.setTimer || function (fn, ms) { return setTimeout(fn, ms); };
    this._clearTimer = opts.clearTimer || function (id) { clearTimeout(id); };
    this._pending = null;
    this._timerId = null;
    this._toastEl = null;
    this._boundUnload = null;
  }

  UndoToastGuardController.prototype.hasPending = function () {
    return Boolean(this._pending);
  };

  UndoToastGuardController.prototype._attachUnloadFlush = function () {
    if (!this._win || typeof this._win.addEventListener !== 'function' || this._boundUnload) {
      return;
    }
    var self = this;
    this._boundUnload = function () {
      self.flushPending();
    };
    this._win.addEventListener('beforeunload', this._boundUnload);
    this._win.addEventListener('pagehide', this._boundUnload);
  };

  UndoToastGuardController.prototype._detachUnloadFlush = function () {
    if (this._win && typeof this._win.removeEventListener === 'function' && this._boundUnload) {
      this._win.removeEventListener('beforeunload', this._boundUnload);
      this._win.removeEventListener('pagehide', this._boundUnload);
      this._boundUnload = null;
    }
  };

  UndoToastGuardController.prototype._ensureToast = function () {
    if (!this._doc || typeof this._doc.createElement !== 'function') return null;
    if (this._toastEl) return this._toastEl;

    var el = this._doc.createElement('div');
    el.id = 'utg-toast';
    el.className = 'utg-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML =
      '<div class="utg-row">' +
        '<span class="utg-label" id="utg-label"></span>' +
        '<div class="utg-actions">' +
          '<button type="button" class="utg-undo-btn" id="utg-undo-btn">Undo</button>' +
        '</div>' +
      '</div>' +
      '<div class="utg-progress-track"><div class="utg-progress-fill" id="utg-progress-fill"></div></div>';

    var self = this;
    var undoBtn = el.querySelector('#utg-undo-btn');
    if (undoBtn) {
      undoBtn.addEventListener('click', function () {
        self.undo();
      });
    }

    if (this._doc.body) this._doc.body.appendChild(el);
    this._toastEl = el;
    return el;
  };

  UndoToastGuardController.prototype._showToast = function (label, durationMs) {
    var el = this._ensureToast();
    if (!el) return;
    var lbl = el.querySelector('#utg-label');
    var fill = el.querySelector('#utg-progress-fill');
    if (lbl) lbl.textContent = label || 'Action pending';
    if (fill) {
      fill.classList.remove('is-animating');
      void fill.offsetWidth;
      fill.style.animationDuration = durationMs + 'ms';
      fill.classList.add('is-animating');
    }
    el.classList.add('is-visible');
  };

  UndoToastGuardController.prototype._hideToast = function () {
    if (!this._toastEl) return;
    this._toastEl.classList.remove('is-visible');
    var fill = this._toastEl.querySelector('#utg-progress-fill');
    if (fill) fill.classList.remove('is-animating');
  };

  UndoToastGuardController.prototype.flushPending = function () {
    if (!this._pending) return false;
    var item = this._pending;
    this._pending = null;
    if (this._timerId !== null) {
      this._clearTimer(this._timerId);
      this._timerId = null;
    }
    this._detachUnloadFlush();
    this._hideToast();
    if (typeof item.onCommit === 'function') {
      item.onCommit(deepClone(item.snapshot));
    }
    return true;
  };

  UndoToastGuardController.prototype.scheduleAction = function (config) {
    var cfg = config || {};
    // Flush any previous un-committed destructive action safely
    if (this._pending) {
      this.flushPending();
    }

    var durationMs = Number.isFinite(cfg.durationMs) && cfg.durationMs > 0 ? cfg.durationMs : 5000;
    this._pending = {
      label: cfg.label || 'Items cleared',
      snapshot: deepClone(cfg.snapshot),
      onCommit: cfg.onCommit,
      onUndo: cfg.onUndo,
      durationMs: durationMs
    };

    this._attachUnloadFlush();
    this._showToast(this._pending.label, durationMs);

    var self = this;
    this._timerId = this._setTimer(function () {
      self.flushPending();
    }, durationMs);

    return true;
  };

  UndoToastGuardController.prototype.undo = function () {
    if (!this._pending) return false;
    var item = this._pending;
    this._pending = null;
    if (this._timerId !== null) {
      this._clearTimer(this._timerId);
      this._timerId = null;
    }
    this._detachUnloadFlush();
    this._hideToast();
    if (typeof item.onUndo === 'function') {
      item.onUndo(deepClone(item.snapshot));
    }
    return true;
  };

  var UndoToastGuard = new UndoToastGuardController();

  return {
    deepClone: deepClone,
    UndoToastGuardController: UndoToastGuardController,
    UndoToastGuard: UndoToastGuard
  };
});

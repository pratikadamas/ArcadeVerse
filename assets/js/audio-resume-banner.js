/**
 * ArcadeVerse - Web Audio Suspended State Auto-Resume Banner Prompt
 * Architectural Implementation for Issue #1643
 *
 * - Monitors registered AudioContext instances and displays a floating prompt only when
 *   audio features are enabled yet ctx.state === 'suspended'.
 * - Attaches one-time pointerdown/keydown unlock listeners that call ctx.resume() and
 *   dismisses the banner smoothly once state === 'running'.
 * - Gracefully handles environments without AudioContext support.
 * - 100% Pure Vanilla JS; zero external packages, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeAudioResumeBanner = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function hasAudioContextSupport(win) {
    var w = win || (typeof window !== 'undefined' ? window : null);
    if (!w) return false;
    return typeof w.AudioContext === 'function' || typeof w.webkitAudioContext === 'function';
  }

  function AudioResumeController(options) {
    var opts = options || {};
    this._doc = opts.document || (typeof document !== 'undefined' ? document : null);
    this._contexts = [];
    this._audioEnabled = opts.audioEnabled !== false;
    this._dismissed = false;
    this._bannerEl = opts.bannerEl || null;
    this._boundUnlock = null;
    this._onStateChange = typeof opts.onStateChange === 'function' ? opts.onStateChange : null;
  }

  AudioResumeController.prototype.isBannerVisible = function () {
    return this._audioEnabled && !this._dismissed && this.isAnySuspended();
  };

  AudioResumeController.prototype.isAnySuspended = function () {
    for (var i = 0; i < this._contexts.length; i++) {
      if (this._contexts[i] && this._contexts[i].state === 'suspended') {
        return true;
      }
    }
    return false;
  };

  AudioResumeController.prototype.setAudioEnabled = function (enabled) {
    this._audioEnabled = Boolean(enabled);
    this.syncUI();
  };

  AudioResumeController.prototype.registerContext = function (ctx) {
    if (!ctx || typeof ctx.resume !== 'function') return false;
    if (this._contexts.indexOf(ctx) === -1) {
      this._contexts.push(ctx);
      var self = this;
      if (typeof ctx.addEventListener === 'function') {
        ctx.addEventListener('statechange', function () {
          self.syncUI();
        });
      }
    }
    this.syncUI();
    return true;
  };

  AudioResumeController.prototype._attachUnlockListeners = function () {
    if (!this._doc || typeof this._doc.addEventListener !== 'function' || this._boundUnlock) {
      return;
    }
    var self = this;
    this._boundUnlock = function () {
      self.resumeAll();
    };
    this._doc.addEventListener('pointerdown', this._boundUnlock, { passive: true });
    this._doc.addEventListener('keydown', this._boundUnlock);
  };

  AudioResumeController.prototype._detachUnlockListeners = function () {
    if (this._doc && typeof this._doc.removeEventListener === 'function' && this._boundUnlock) {
      this._doc.removeEventListener('pointerdown', this._boundUnlock);
      this._doc.removeEventListener('keydown', this._boundUnlock);
      this._boundUnlock = null;
    }
  };

  AudioResumeController.prototype.syncUI = function () {
    var visible = this.isBannerVisible();
    if (visible) {
      this._attachUnlockListeners();
    } else {
      this._detachUnlockListeners();
    }

    if (this._bannerEl && this._bannerEl.classList) {
      if (visible) {
        this._bannerEl.classList.add('is-visible');
        this._bannerEl.setAttribute('aria-hidden', 'false');
      } else {
        this._bannerEl.classList.remove('is-visible');
        this._bannerEl.setAttribute('aria-hidden', 'true');
      }
    }

    if (this._onStateChange) {
      this._onStateChange(visible);
    }
    return visible;
  };

  AudioResumeController.prototype.resumeAll = function () {
    var self = this;
    var promises = [];
    for (var i = 0; i < this._contexts.length; i++) {
      var ctx = this._contexts[i];
      if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        promises.push(Promise.resolve(ctx.resume()));
      }
    }
    return Promise.all(promises).then(function () {
      self.syncUI();
      return !self.isAnySuspended();
    });
  };

  AudioResumeController.prototype.dismiss = function () {
    this._dismissed = true;
    this.syncUI();
  };

  AudioResumeController.prototype.destroy = function () {
    this._detachUnlockListeners();
    this._contexts = [];
    if (this._bannerEl && this._bannerEl.parentNode) {
      this._bannerEl.parentNode.removeChild(this._bannerEl);
      this._bannerEl = null;
    }
  };

  function createBannerElement(doc, controller) {
    if (!doc || typeof doc.createElement !== 'function') return null;
    var existing = doc.getElementById('audio-resume-banner');
    if (existing) return existing;

    var banner = doc.createElement('div');
    banner.id = 'audio-resume-banner';
    banner.className = 'audio-resume-banner';
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    banner.setAttribute('aria-hidden', 'true');
    banner.innerHTML =
      '<span class="audio-resume-text">Audio is muted by browser policy - Tap anywhere or click Enable Sound</span>' +
      '<button type="button" class="audio-resume-btn" id="audio-resume-enable-btn">Enable Sound</button>' +
      '<button type="button" class="audio-resume-dismiss" id="audio-resume-dismiss-btn" aria-label="Dismiss audio prompt">x</button>';

    var enableBtn = banner.querySelector('#audio-resume-enable-btn');
    var dismissBtn = banner.querySelector('#audio-resume-dismiss-btn');
    if (enableBtn) {
      enableBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        controller.resumeAll();
      });
    }
    if (dismissBtn) {
      dismissBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        controller.dismiss();
      });
    }

    if (doc.body) doc.body.appendChild(banner);
    return banner;
  }

  var sharedController = null;
  function getSharedController() {
    if (sharedController) return sharedController;
    var doc = typeof document !== 'undefined' ? document : null;
    sharedController = new AudioResumeController({ document: doc });
    if (doc && doc.body) {
      sharedController._bannerEl = createBannerElement(doc, sharedController);
    }
    return sharedController;
  }

  return {
    hasAudioContextSupport: hasAudioContextSupport,
    AudioResumeController: AudioResumeController,
    getSharedController: getSharedController
  };
});

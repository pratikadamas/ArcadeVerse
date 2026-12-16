(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGlobalMuteToggle = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'av_sound_muted';
  var SVG_SPEAKER = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';
  var SVG_MUTED = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';

  function createMuteController(opts) {
    var options = opts || {};
    var storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var win = options.window || (typeof window !== 'undefined' ? window : null);
    var doc = options.document || (typeof document !== 'undefined' ? document : null);
    var btnEl = null;

    function readMuted() {
      if (!storage || !storage.getItem) return false;
      return storage.getItem(STORAGE_KEY) === 'true';
    }

    var muted = readMuted();

    function updateButton() {
      if (!btnEl) return;
      btnEl.classList.toggle('is-muted', muted);
      btnEl.setAttribute('aria-pressed', muted ? 'true' : 'false');
      btnEl.setAttribute('aria-label', muted ? 'Unmute all audio' : 'Mute all audio');
      btnEl.innerHTML = (muted ? SVG_MUTED : SVG_SPEAKER) + '<span class="gmt-label">' + (muted ? 'Muted' : 'Sound') + '</span>';
    }

    function broadcast() {
      if (win && win.dispatchEvent && typeof CustomEvent === 'function') {
        win.dispatchEvent(new CustomEvent('av:mute-changed', { detail: { muted: muted } }));
      }
      if (typeof options.onChange === 'function') {
        options.onChange(muted);
      }
    }

    function setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      if (storage && storage.setItem) {
        storage.setItem(STORAGE_KEY, muted ? 'true' : 'false');
      }
      updateButton();
      broadcast();
      return muted;
    }

    function toggle() {
      return setMuted(!muted);
    }

    function onStorage(evt) {
      if (evt && evt.key === STORAGE_KEY) {
        muted = evt.newValue === 'true';
        updateButton();
        broadcast();
      }
    }

    if (doc && doc.createElement) {
      btnEl = doc.createElement('button');
      btnEl.type = 'button';
      btnEl.className = 'gmt-toggle';
      btnEl.addEventListener('click', toggle);
      updateButton();
      if (doc.body && doc.body.appendChild) {
        doc.body.appendChild(btnEl);
      }
    }

    if (win && win.addEventListener) {
      win.addEventListener('storage', onStorage);
    }

    return {
      isMuted: function () { return muted; },
      setMuted: setMuted,
      toggle: toggle,
      destroy: function () {
        if (win && win.removeEventListener) {
          win.removeEventListener('storage', onStorage);
        }
        if (btnEl && btnEl.parentNode) {
          btnEl.parentNode.removeChild(btnEl);
        }
        btnEl = null;
      }
    };
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    createMuteController();
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    createMuteController: createMuteController
  };
});

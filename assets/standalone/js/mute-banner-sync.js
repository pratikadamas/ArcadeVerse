(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMuteBannerSync = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'av_sound_muted';
  var SVG_MUTED = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';

  function shouldShowMuteReminder(state) {
    var s = state || {};
    var isMuted = Boolean(s.muted);
    var volZero = typeof s.volume === 'number' && Number.isFinite(s.volume) && s.volume <= 0;
    return isMuted || volZero;
  }

  function formatAriaStatus(state) {
    var s = state || {};
    if (Boolean(s.muted)) return 'Audio muted';
    if (typeof s.volume === 'number' && Number.isFinite(s.volume) && s.volume <= 0) {
      return 'Volume set to 0%';
    }
    return 'Audio active';
  }

  function createMuteBannerSync(opts) {
    var options = opts || {};
    var win = options.window !== undefined ? options.window : (typeof window !== 'undefined' ? window : null);
    var doc = options.document !== undefined ? options.document : (typeof document !== 'undefined' ? document : null);
    var storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    var container = options.container || null;

    var state = {
      muted: readSavedMute(),
      volume: options.volume !== undefined ? options.volume : 1
    };
    var pillEl = null;

    function readSavedMute() {
      try {
        if (storage && typeof storage.getItem === 'function') {
          return storage.getItem(STORAGE_KEY) === 'true';
        }
      } catch (_) {
        return false;
      }
      return false;
    }

    function render() {
      if (!doc) return;
      if (!pillEl) {
        pillEl = doc.createElement('span');
        pillEl.className = 'mbs-pill';
        pillEl.setAttribute('role', 'status');
        pillEl.setAttribute('aria-live', 'polite');
        var target = container || (doc.body ? doc.body : null);
        if (target && target.appendChild) target.appendChild(pillEl);
      }
      var visible = shouldShowMuteReminder(state);
      var label = formatAriaStatus(state);
      pillEl.classList.toggle('is-visible', visible);
      pillEl.setAttribute('aria-label', label);
      pillEl.innerHTML = visible ? SVG_MUTED + '<span>' + label + '</span>' : '';
    }

    function updateState(patch) {
      if (patch.muted !== undefined) state.muted = Boolean(patch.muted);
      if (patch.volume !== undefined) state.volume = patch.volume;
      render();
      if (typeof options.onChange === 'function') {
        options.onChange({
          muted: state.muted,
          volume: state.volume,
          visible: shouldShowMuteReminder(state),
          statusText: formatAriaStatus(state)
        });
      }
    }

    function onMuteEvent(evt) {
      if (evt && evt.detail && evt.detail.muted !== undefined) {
        updateState({ muted: evt.detail.muted });
      }
    }

    function onStorageEvent(evt) {
      if (evt && evt.key === STORAGE_KEY) {
        updateState({ muted: evt.newValue === 'true' });
      }
    }

    if (win && win.addEventListener) {
      win.addEventListener('av:mute-changed', onMuteEvent);
      win.addEventListener('storage', onStorageEvent);
    }

    render();

    return {
      getState: function () {
        return {
          muted: state.muted,
          volume: state.volume,
          visible: shouldShowMuteReminder(state),
          statusText: formatAriaStatus(state)
        };
      },
      updateState: updateState,
      destroy: function () {
        if (win && win.removeEventListener) {
          win.removeEventListener('av:mute-changed', onMuteEvent);
          win.removeEventListener('storage', onStorageEvent);
        }
        if (pillEl && pillEl.parentNode) {
          pillEl.parentNode.removeChild(pillEl);
        }
        pillEl = null;
      }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    shouldShowMuteReminder: shouldShowMuteReminder,
    formatAriaStatus: formatAriaStatus,
    createMuteBannerSync: createMuteBannerSync
  };
});

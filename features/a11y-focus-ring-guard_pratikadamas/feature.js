(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeA11yFocusRingGuard = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_a11y_focus_ring_guard';

  function getSafeStorage(customStorage) {
    if (customStorage) return customStorage;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function loadPreference(customStorage) {
    var store = getSafeStorage(customStorage);
    if (!store) return true;
    try {
      var val = store.getItem(STORAGE_KEY);
      if (val === null) return true;
      return val === 'true';
    } catch (_) {
      return true;
    }
  }

  function savePreference(enabled, customStorage) {
    if (typeof enabled !== 'boolean') {
      throw new Error('enabled must be a boolean.');
    }
    var store = getSafeStorage(customStorage);
    if (store) {
      try {
        store.setItem(STORAGE_KEY, String(enabled));
      } catch (_) {}
    }
    return enabled;
  }

  function resetPreference(customStorage) {
    var store = getSafeStorage(customStorage);
    if (store) {
      try {
        store.removeItem(STORAGE_KEY);
      } catch (_) {}
    }
    return true;
  }

  function createModalityTracker(initialModality) {
    var modality = initialModality === 'keyboard' ? 'keyboard' : 'pointer';

    function onKeyDown(key) {
      if (typeof key !== 'string' || !key) return modality;
      if (key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta') {
        return modality;
      }
      modality = 'keyboard';
      return modality;
    }

    function onPointerDown() {
      modality = 'pointer';
      return modality;
    }

    function getModality() {
      return modality;
    }

    return {
      onKeyDown: onKeyDown,
      onPointerDown: onPointerDown,
      getModality: getModality
    };
  }

  function applyFocusGuardClasses(rootEl, enabled, modality) {
    if (!rootEl || !rootEl.classList) return;
    rootEl.classList.toggle('a11y-focus-guard', Boolean(enabled));
    rootEl.classList.toggle('a11y-keyboard-modality', Boolean(enabled) && modality === 'keyboard');
  }

  var activeInstance = null;

  function init(options) {
    if (typeof document === 'undefined') {
      return null;
    }

    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }

    var opts = options || {};
    var rootEl = opts.rootEl || document.documentElement;
    var enabled = loadPreference(opts.storage);
    var tracker = createModalityTracker('pointer');
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var signal = controller ? controller.signal : undefined;

    function sync() {
      applyFocusGuardClasses(rootEl, enabled, tracker.getModality());
    }

    if (typeof window !== 'undefined') {
      var listenerOpts = signal ? { signal: signal, capture: true } : true;
      window.addEventListener('keydown', function (evt) {
        tracker.onKeyDown(evt.key);
        sync();
      }, listenerOpts);
      window.addEventListener('pointerdown', function () {
        tracker.onPointerDown();
        sync();
      }, listenerOpts);
    }

    sync();

    var instance = {
      setEnabled: function (nextEnabled) {
        enabled = savePreference(Boolean(nextEnabled), opts.storage);
        sync();
      },
      reset: function () {
        enabled = resetPreference(opts.storage);
        sync();
      },
      getState: function () {
        return { enabled: enabled, modality: tracker.getModality() };
      },
      destroy: function () {
        if (controller) {
          controller.abort();
        }
        applyFocusGuardClasses(rootEl, false, 'pointer');
        if (activeInstance === instance) {
          activeInstance = null;
        }
      }
    };

    activeInstance = instance;
    return instance;
  }

  function destroy() {
    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    loadPreference: loadPreference,
    savePreference: savePreference,
    resetPreference: resetPreference,
    createModalityTracker: createModalityTracker,
    applyFocusGuardClasses: applyFocusGuardClasses,
    init: init,
    destroy: destroy
  };
}));

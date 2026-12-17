(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeModalViewportZoom = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_modal_zoom_preset';
  var PRESETS = ['75%', '100%', '125%', 'Fit'];

  function normalizePreset(val) {
    return PRESETS.indexOf(val) !== -1 ? val : 'Fit';
  }

  function nextZoomPreset(current) {
    var idx = PRESETS.indexOf(normalizePreset(current));
    return PRESETS[(idx + 1) % PRESETS.length];
  }

  function readZoomPreset(storage) {
    try {
      return normalizePreset(storage ? storage.getItem(STORAGE_KEY) : 'Fit');
    } catch (_) {
      return 'Fit';
    }
  }

  function writeZoomPreset(storage, preset) {
    var clean = normalizePreset(preset);
    try {
      if (storage) storage.setItem(STORAGE_KEY, clean);
    } catch (_) {
      // ignore
    }
    return clean;
  }

  function mountZoomStepper(headerEl, stageEl, options) {
    if (!headerEl || !stageEl || typeof document === 'undefined') return null;
    var opts = options || {};
    var storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var preset = readZoomPreset(storage);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'av-zoom-stepper-btn';

    function apply() {
      btn.textContent = 'Zoom: ' + preset;
      stageEl.dataset.zoomPreset = preset;
      stageEl.style.transform = preset === 'Fit' ? '' : 'scale(' + (parseInt(preset, 10) / 100) + ')';
      writeZoomPreset(storage, preset);
    }

    btn.addEventListener('click', function () {
      preset = nextZoomPreset(preset);
      apply();
    });

    headerEl.appendChild(btn);
    apply();
    return { next: function () { preset = nextZoomPreset(preset); apply(); return preset; } };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    PRESETS: PRESETS,
    normalizePreset: normalizePreset,
    nextZoomPreset: nextZoomPreset,
    readZoomPreset: readZoomPreset,
    writeZoomPreset: writeZoomPreset,
    mountZoomStepper: mountZoomStepper
  };
}));

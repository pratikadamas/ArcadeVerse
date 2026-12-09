(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ModalAspectPresets = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PRESETS = {
    'auto': { label: 'Auto Fit', ratio: null },
    '4:3': { label: '4:3 Retro', ratio: 4 / 3 },
    '16:9': { label: '16:9 Wide', ratio: 16 / 9 },
    '1:1': { label: '1:1 Square', ratio: 1 }
  };

  function computeFrameSize(presetKey, maxW, maxH) {
    const p = PRESETS[presetKey] || PRESETS.auto;
    if (!p.ratio) return { width: maxW, height: maxH };
    let width = maxW;
    let height = Math.round(width / p.ratio);
    if (height > maxH) {
      height = maxH;
      width = Math.round(height * p.ratio);
    }
    return { width, height };
  }

  function isValidPreset(key) {
    return Object.prototype.hasOwnProperty.call(PRESETS, key);
  }

  return { PRESETS, computeFrameSize, isValidPreset };
}));

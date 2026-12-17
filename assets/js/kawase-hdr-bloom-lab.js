(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKawaseHdrBloomLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function softKneeThreshold(luma, threshold, knee) {
    var t = typeof threshold === 'number' ? threshold : 1.0;
    var k = Math.max(1e-5, typeof knee === 'number' ? knee : 0.5);
    var soft = luma - t + k;
    soft = Math.max(0, Math.min(2 * k, soft));
    soft = (soft * soft) / (4 * k);
    var contrib = Math.max(soft, luma - t);
    return Math.max(0, contrib / Math.max(luma, 1e-5));
  }

  function buildMipPyramidDimensions(width, height, levels) {
    var dims = [];
    var w = Math.max(1, width);
    var h = Math.max(1, height);
    for (var i = 0; i < (levels || 5); i += 1) {
      dims.push({ width: w, height: h });
      w = Math.max(1, Math.floor(w / 2));
      h = Math.max(1, Math.floor(h / 2));
    }
    return dims;
  }

  function mountKawaseLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-khb-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-khb-canvas';
    canvas.width = 640;
    canvas.height = 300;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    softKneeThreshold: softKneeThreshold,
    buildMipPyramidDimensions: buildMipPyramidDimensions,
    mountKawaseLab: mountKawaseLab
  };
}));

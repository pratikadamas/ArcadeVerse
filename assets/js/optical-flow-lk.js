/**
 * Real-Time 2D Optical Flow (Lucas-Kanade) Motion-Vector Field Studio
 * Pure Vanilla JS + ImageData 2x2 structure tensor optical flow solver.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OpticalFlowLK = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function lucasKanadePatch(I1, I2, width, height, cx, cy, halfWin) {
    const hw = halfWin || 3;
    let sxx = 0, sxy = 0, syy = 0, sxt = 0, syt = 0;

    for (let dy = -hw; dy <= hw; dy++) {
      const y = Math.max(1, Math.min(height - 2, cy + dy));
      for (let dx = -hw; dx <= hw; dx++) {
        const x = Math.max(1, Math.min(width - 2, cx + dx));
        const idx = y * width + x;
        const ix = 0.5 * (I1[idx + 1] - I1[idx - 1]);
        const iy = 0.5 * (I1[idx + width] - I1[idx - width]);
        const it = I2[idx] - I1[idx];

        sxx += ix * ix;
        sxy += ix * iy;
        syy += iy * iy;
        sxt += ix * it;
        syt += iy * it;
      }
    }

    const det = sxx * syy - sxy * sxy;
    if (Math.abs(det) < 1e-4) return { u: 0, v: 0, valid: false };
    return {
      u: (-syy * sxt + sxy * syt) / det,
      v: (sxy * sxt - sxx * syt) / det,
      valid: true
    };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'lk-lab-shell';
    root.innerHTML = '<h2>Lucas-Kanade Optical Flow Studio</h2><p>2x2 Structure Tensor Motion-Vector Field</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    canvas.className = 'lk-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    lucasKanadePatch: lucasKanadePatch,
    initUI: initUI
  };
}));

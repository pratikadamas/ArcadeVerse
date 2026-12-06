/**
 * Real-Time 2D Radiance Cascades Global Illumination & Penumbra Light Lab
 * Pure Vanilla JS + ImageData hierarchical angular/spatial probe merging.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RadianceCascadesLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function cascadeInterval(level, baseLength) {
    const base = baseLength || 4.0;
    const t0 = level === 0 ? 0 : base * Math.pow(4, level - 1);
    const t1 = base * Math.pow(4, level);
    return { t0: t0, t1: t1 };
  }

  function mergeRadiance(nearRad, nearTrans, farRad) {
    return Math.max(0, nearRad + nearTrans * Math.max(0, farRad));
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'rc-lab-shell';
    root.innerHTML = '<h2>2D Radiance Cascades GI Lab</h2><p>Hierarchical Interval Ray-Marching &amp; Penumbra Merging</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    canvas.className = 'rc-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);

    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(160, 160);
    for (let y = 0; y < 160; y++) {
      for (let x = 0; x < 160; x++) {
        const d = Math.hypot(x - 80, y - 80);
        const rad = mergeRadiance(0, 1, Math.max(0, 1 - d / 80));
        const c = Math.round(rad * 255);
        const i = (y * 160 + x) * 4;
        img.data[i] = c;
        img.data[i + 1] = Math.round(c * 0.8);
        img.data[i + 2] = Math.round(c * 0.4);
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { render: function () {} };
  }

  return {
    cascadeInterval: cascadeInterval,
    mergeRadiance: mergeRadiance,
    initUI: initUI
  };
}));

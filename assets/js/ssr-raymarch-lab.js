/**
 * Screen-Space Reflections (SSR) 2D Ray-Marching & Glossy Roughness Lab
 * Pure Vanilla JS + ImageData height-buffer SSR ray-marcher.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SSRRaymarchLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function reflect(ix, iy, nx, ny) {
    const dot = ix * nx + iy * ny;
    return { x: ix - 2 * dot * nx, y: iy - 2 * dot * ny };
  }

  function marchHeightBuffer(heights, startX, startY, dirX, dirY, maxSteps, stepSize) {
    const steps = maxSteps || 64;
    const ds = stepSize || 1.0;
    let x = startX, y = startY;
    for (let s = 1; s <= steps; s++) {
      x += dirX * ds;
      y += dirY * ds;
      const ix = Math.round(x);
      if (ix < 0 || ix >= heights.length) return { hit: false, x: ix, y: y, steps: s };
      if (y <= heights[ix]) return { hit: true, x: ix, y: y, steps: s };
    }
    return { hit: false, x: Math.round(x), y: y, steps: steps };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'ssr-lab-shell';
    root.innerHTML = '<h2>Screen-Space Reflections (SSR) Lab</h2><p>2D Height-Buffer Ray-Marching &amp; Roughness</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 200;
    canvas.className = 'ssr-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    reflect: reflect,
    marchHeightBuffer: marchHeightBuffer,
    initUI: initUI
  };
}));

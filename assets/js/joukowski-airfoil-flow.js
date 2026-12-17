(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeJoukowskiAirfoilFlow = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function joukowskiMap(zx, zy, c) {
    var r2 = zx * zx + zy * zy || 1e-12;
    var c2 = c * c;
    return {
      wx: zx + (c2 * zx) / r2,
      wy: zy - (c2 * zy) / r2
    };
  }

  function kuttaCirculation(U, radius, alphaRad) {
    return 4 * Math.PI * U * radius * Math.sin(alphaRad);
  }

  function liftCoefficient(alphaRad) {
    return 2 * Math.PI * Math.sin(alphaRad);
  }

  function mountJoukowskiLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-jaf-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-jaf-canvas';
    canvas.width = 640;
    canvas.height = 320;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    joukowskiMap: joukowskiMap,
    kuttaCirculation: kuttaCirculation,
    liftCoefficient: liftCoefficient,
    mountJoukowskiLab: mountJoukowskiLab
  };
}));

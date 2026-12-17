(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePoincareHyperbolicTiling = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function cAdd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
  function cSub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
  function cMul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
  function cConj(a) { return [a[0], -a[1]]; }
  function cDiv(a, b) {
    var d = b[0] * b[0] + b[1] * b[1] || 1e-12;
    return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
  }

  function mobiusPan(z, a) {
    // T_a(z) = (z + a) / (1 + conj(a) * z)
    var num = cAdd(z, a);
    var den = cAdd([1, 0], cMul(cConj(a), z));
    return cDiv(num, den);
  }

  function isHyperbolicTessellation(p, q) {
    return (p - 2) * (q - 2) > 4;
  }

  function mountPoincareLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-pht-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-pht-canvas';
    canvas.width = 480;
    canvas.height = 480;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    mobiusPan: mobiusPan,
    isHyperbolicTessellation: isHyperbolicTessellation,
    mountPoincareLab: mountPoincareLab
  };
}));

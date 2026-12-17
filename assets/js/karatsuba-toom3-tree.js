(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKaratsubaToom3Tree = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function schoolbookMul(a, b) {
    var out = new Array(a.length + b.length).fill(0);
    for (var i = 0; i < a.length; i += 1) {
      for (var j = 0; j < b.length; j += 1) {
        out[i + j] += a[i] * b[j];
      }
    }
    return out;
  }

  function addPoly(a, b) {
    var n = Math.max(a.length, b.length);
    var out = new Array(n).fill(0);
    for (var i = 0; i < n; i += 1) out[i] = (a[i] || 0) + (b[i] || 0);
    return out;
  }

  function subPoly(a, b) {
    var n = Math.max(a.length, b.length);
    var out = new Array(n).fill(0);
    for (var i = 0; i < n; i += 1) out[i] = (a[i] || 0) - (b[i] || 0);
    return out;
  }

  function karatsubaMul(a, b) {
    var n = Math.max(a.length, b.length);
    if (n <= 4) return schoolbookMul(a, b);
    var m = Math.ceil(n / 2);
    var a0 = a.slice(0, m);
    var a1 = a.slice(m);
    var b0 = b.slice(0, m);
    var b1 = b.slice(m);

    var z0 = karatsubaMul(a0, b0);
    var z2 = karatsubaMul(a1, b1);
    var z1 = subPoly(karatsubaMul(addPoly(a0, a1), addPoly(b0, b1)), addPoly(z0, z2));

    var res = new Array(a.length + b.length).fill(0);
    for (var i = 0; i < z0.length; i += 1) res[i] += z0[i];
    for (var j = 0; j < z1.length; j += 1) res[j + m] += z1[j];
    for (var k = 0; k < z2.length; k += 1) res[k + 2 * m] += z2[k];
    return res;
  }

  function mountKaratsubaLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-ktt-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-ktt-canvas';
    canvas.width = 640;
    canvas.height = 300;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    schoolbookMul: schoolbookMul,
    karatsubaMul: karatsubaMul,
    mountKaratsubaLab: mountKaratsubaLab
  };
}));

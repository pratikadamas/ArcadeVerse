(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeEdgeTangentFlowLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeStructureTensorTangent(gx, gy) {
    var gxx = gx * gx;
    var gyy = gy * gy;
    var gxy = gx * gy;
    var trace = gxx + gyy;
    var det = gxx * gyy - gxy * gxy;
    var disc = Math.sqrt(Math.max(0, trace * trace - 4 * det));
    var l1 = 0.5 * (trace + disc);
    var l2 = 0.5 * (trace - disc);
    var coherence = trace > 1e-8 ? Math.max(0, Math.min(1, (l1 - l2) / trace)) : 0;

    var tx = -gy;
    var ty = gx;
    var len = Math.hypot(tx, ty);
    if (len < 1e-8) return { tx: 1, ty: 0, coherence: 0 };
    return { tx: tx / len, ty: ty / len, coherence: coherence };
  }

  function mountEtfLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-etf-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-etf-canvas';
    canvas.width = 640;
    canvas.height = 300;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    computeStructureTensorTangent: computeStructureTensorTangent,
    mountEtfLab: mountEtfLab
  };
}));

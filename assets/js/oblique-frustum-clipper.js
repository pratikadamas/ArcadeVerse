(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeObliqueFrustumClipper = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function reflectPointAcrossPlane(point, plane) {
    var nx = plane[0]; var ny = plane[1]; var nz = plane[2]; var d = plane[3];
    var lenSq = nx * nx + ny * ny + nz * nz || 1;
    var dist = (nx * point[0] + ny * point[1] + nz * point[2] + d) / lenSq;
    return [
      point[0] - 2 * dist * nx,
      point[1] - 2 * dist * ny,
      point[2] - 2 * dist * nz
    ];
  }

  function applyObliqueNearPlane(projMatrix, clipPlane) {
    var m = projMatrix.slice();
    var qx = (Math.sign(clipPlane[0]) + m[8]) / m[0];
    var qy = (Math.sign(clipPlane[1]) + m[9]) / m[5];
    var qz = -1.0;
    var qw = (1.0 + m[10]) / m[14];
    var dotCQ = clipPlane[0] * qx + clipPlane[1] * qy + clipPlane[2] * qz + clipPlane[3] * qw;
    var scale = 2.0 / (Math.abs(dotCQ) > 1e-6 ? dotCQ : 1e-6);

    m[2] = clipPlane[0] * scale;
    m[6] = clipPlane[1] * scale;
    m[10] = clipPlane[2] * scale + 1.0;
    m[14] = clipPlane[3] * scale;
    return m;
  }

  function mountFrustumLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-ofc-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-ofc-canvas';
    canvas.width = 640;
    canvas.height = 320;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    reflectPointAcrossPlane: reflectPointAcrossPlane,
    applyObliqueNearPlane: applyObliqueNearPlane,
    mountFrustumLab: mountFrustumLab
  };
}));

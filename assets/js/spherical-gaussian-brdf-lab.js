(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSphericalGaussianBrdfLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function sgInnerProduct(sg1, sg2) {
    var lm = sg1.sharpness + sg2.sharpness;
    var ax = sg1.sharpness * sg1.axis[0] + sg2.sharpness * sg2.axis[0];
    var ay = sg1.sharpness * sg1.axis[1] + sg2.sharpness * sg2.axis[1];
    var az = sg1.sharpness * sg1.axis[2] + sg2.sharpness * sg2.axis[2];
    var len = Math.hypot(ax, ay, az);
    if (len < 1e-8) return 0;
    var expo = Math.exp(len - lm);
    var sinhTerm = (1 - Math.exp(-2 * len)) / (2 * len);
    return 4 * Math.PI * sg1.amplitude * sg2.amplitude * expo * sinhTerm;
  }

  function mountSgLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-sg-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-sg-canvas';
    canvas.width = 640;
    canvas.height = 300;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    sgInnerProduct: sgInnerProduct,
    mountSgLab: mountSgLab
  };
}));

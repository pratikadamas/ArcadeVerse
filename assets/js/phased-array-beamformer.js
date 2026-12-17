(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePhasedArrayBeamformer = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeArrayFactor(numElements, dOverLambda, thetaRad, theta0Rad) {
    var N = Math.max(1, numElements || 8);
    var re = 0;
    var im = 0;
    var phaseStep = 2 * Math.PI * dOverLambda * (Math.sin(thetaRad) - Math.sin(theta0Rad));
    for (var n = 0; n < N; n += 1) {
      var phi = n * phaseStep;
      re += Math.cos(phi);
      im += Math.sin(phi);
    }
    return Math.hypot(re, im) / N;
  }

  function mountBeamformerLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-pab-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-pab-canvas';
    canvas.width = 640;
    canvas.height = 320;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    computeArrayFactor: computeArrayFactor,
    mountBeamformerLab: mountBeamformerLab
  };
}));

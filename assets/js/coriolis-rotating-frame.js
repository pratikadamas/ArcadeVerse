(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCoriolisRotatingFrame = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function inertialToRotating(x, y, omega, t) {
    var theta = omega * t;
    var c = Math.cos(theta);
    var s = Math.sin(theta);
    return {
      xr: c * x + s * y,
      yr: -s * x + c * y
    };
  }

  function simulateDualFrame(options) {
    var opts = options || {};
    var x0 = opts.x0 || 0;
    var y0 = opts.y0 || 0;
    var vx = typeof opts.vx === 'number' ? opts.vx : 1.0;
    var vy = typeof opts.vy === 'number' ? opts.vy : 0.0;
    var omega = typeof opts.omega === 'number' ? opts.omega : 1.2;
    var dt = opts.dt || 0.01;
    var steps = opts.steps || 200;

    var inertial = [];
    var rotating = [];
    for (var i = 0; i <= steps; i += 1) {
      var t = i * dt;
      var xi = x0 + vx * t;
      var yi = y0 + vy * t;
      inertial.push({ x: xi, y: yi, t: t });
      var rot = inertialToRotating(xi, yi, omega, t);
      rotating.push({ x: rot.xr, y: rot.yr, t: t });
    }
    return { inertial: inertial, rotating: rotating };
  }

  function mountCoriolisLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-crf-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-crf-canvas';
    canvas.width = 760;
    canvas.height = 360;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    inertialToRotating: inertialToRotating,
    simulateDualFrame: simulateDualFrame,
    mountCoriolisLab: mountCoriolisLab
  };
}));

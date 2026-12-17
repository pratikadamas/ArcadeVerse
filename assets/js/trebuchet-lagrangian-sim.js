(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTrebuchetLagrangianSim = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeParabolicRange(v0, angleRad, y0, g) {
    var grav = g || 9.81;
    var vx = v0 * Math.cos(angleRad);
    var vy = v0 * Math.sin(angleRad);
    var tFlight = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * grav * y0))) / grav;
    return vx * tFlight;
  }

  function simulateTrebuchetRelease(options) {
    var opts = options || {};
    var mCw = opts.counterweightMass || 100;
    var mProj = opts.projectileMass || 2;
    var dropH = opts.dropHeight || 3.0;
    var eff = opts.efficiency || 0.72;
    var g = 9.81;

    var potentialEnergy = mCw * g * dropH;
    var kineticProj = potentialEnergy * eff;
    var vRelease = Math.sqrt((2 * kineticProj) / mProj);
    var range = computeParabolicRange(vRelease, Math.PI / 4, 4.5, g);

    return {
      potentialEnergy: potentialEnergy,
      kineticEnergy: kineticProj,
      vRelease: vRelease,
      range: range
    };
  }

  function mountTrebuchetLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-tls-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-tls-canvas';
    canvas.width = 760;
    canvas.height = 360;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    computeParabolicRange: computeParabolicRange,
    simulateTrebuchetRelease: simulateTrebuchetRelease,
    mountTrebuchetLab: mountTrebuchetLab
  };
}));

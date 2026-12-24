(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeInternalWaveBuoyancy = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeBruntVaisalaN2(rho0, dRhoDz, g) {
    if (!Number.isFinite(rho0) || rho0 <= 0) {
      throw new RangeError('Reference density rho0 must be > 0');
    }
    var grav = Number.isFinite(g) ? g : 9.81;
    var n2 = -(grav / rho0) * (Number.isFinite(dRhoDz) ? dRhoDz : 0);
    return {
      n2: n2,
      stable: n2 >= 0,
      convectiveInstability: n2 < 0,
      N: n2 > 0 ? Math.sqrt(n2) : 0
    };
  }

  function computeInternalWaveVelocities(kx, kz, N) {
    var k2 = kx * kx + kz * kz;
    if (k2 <= 1e-12 || N <= 0) {
      return { omega: 0, cp: { x: 0, z: 0 }, cg: { x: 0, z: 0 } };
    }
    var k = Math.sqrt(k2);
    var absKx = Math.abs(kx);
    var signKx = kx >= 0 ? 1 : -1;
    var omega = (N * absKx) / k;

    var cp = {
      x: (omega * kx) / k2,
      z: (omega * kz) / k2
    };
    var k3 = k2 * k;
    var cg = {
      x: (N * signKx * kz * kz) / k3,
      z: (-N * signKx * kx * kz) / k3
    };

    return { omega: omega, cp: cp, cg: cg };
  }

  function traceParcelRay(z0, vz0, n2, dt, steps) {
    var count = Math.max(1, Math.min(2000, Math.round(steps || 100)));
    var step = Math.max(0.001, Math.min(0.25, dt || 0.05));
    var z = Number.isFinite(z0) ? z0 : 0;
    var vz = Number.isFinite(vz0) ? vz0 : 0;
    var trace = [{ t: 0, z: z, vz: vz }];

    for (var i = 1; i <= count; i++) {
      var az = -n2 * z;
      vz += az * step;
      z += vz * step;
      if (!Number.isFinite(z) || !Number.isFinite(vz)) break;
      trace.push({ t: i * step, z: z, vz: vz });
    }
    return trace;
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    var bv = computeBruntVaisalaN2(1.225, -0.015, 9.81);
    var vel = computeInternalWaveVelocities(0.02, 0.04, bv.N);
    container.innerHTML =
      '<div class="iwb-panel" role="region" aria-label="Brunt-Vaisala Internal Wave Solver">' +
      '  <h3>Brunt-Vaisala Stratified Buoyancy &amp; Internal Waves</h3>' +
      '  <div class="iwb-stats">N^2 = <strong>' + bv.n2.toFixed(4) + '</strong> | omega = <strong>' + vel.omega.toFixed(4) + ' rad/s</strong></div>' +
      '</div>';
    return { bv: bv, vel: vel };
  }

  return {
    computeBruntVaisalaN2: computeBruntVaisalaN2,
    computeInternalWaveVelocities: computeInternalWaveVelocities,
    traceParcelRay: traceParcelRay,
    mount: mount
  };
});

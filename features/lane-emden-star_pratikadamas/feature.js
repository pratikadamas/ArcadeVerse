(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLaneEmdenStar = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function integrateLaneEmden(n, opts) {
    if (!Number.isFinite(n) || n < 0) {
      throw new RangeError('Polytropic index n must be a finite number >= 0');
    }
    var options = opts || {};
    var h = options.dxi || 0.005;
    var maxXi = options.maxXi || 12;

    var xi = 1e-4;
    var xi2 = xi * xi;
    var theta = 1 - xi2 / 6 + (n * xi2 * xi2) / 120;
    var dtheta = -xi / 3 + (n * xi2 * xi) / 30;

    var samples = [{ xi: 0, theta: 1, dtheta: 0 }, { xi: xi, theta: theta, dtheta: dtheta }];
    var surfaceXi = null;
    var surfaceSlope = null;

    function deriv(x, th, dth) {
      var thPow = th > 0 ? Math.pow(th, n) : 0;
      return -(2 / x) * dth - thPow;
    }

    while (xi < maxXi) {
      var k1t = dtheta;
      var k1d = deriv(xi, theta, dtheta);

      var k2t = dtheta + 0.5 * h * k1d;
      var k2d = deriv(xi + 0.5 * h, theta + 0.5 * h * k1t, k2t);

      var k3t = dtheta + 0.5 * h * k2d;
      var k3d = deriv(xi + 0.5 * h, theta + 0.5 * h * k2t, k3t);

      var k4t = dtheta + h * k3d;
      var k4d = deriv(xi + h, theta + h * k3t, k4t);

      var nextXi = xi + h;
      var nextTheta = theta + (h / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
      var nextDtheta = dtheta + (h / 6) * (k1d + 2 * k2d + 2 * k3d + k4d);

      if (nextTheta <= 0) {
        var frac = theta / (theta - nextTheta);
        surfaceXi = xi + frac * h;
        surfaceSlope = dtheta + frac * (nextDtheta - dtheta);
        samples.push({ xi: surfaceXi, theta: 0, dtheta: surfaceSlope });
        break;
      }

      xi = nextXi;
      theta = nextTheta;
      dtheta = nextDtheta;
      samples.push({ xi: xi, theta: theta, dtheta: dtheta });
    }

    return {
      n: n,
      samples: samples,
      surfaceXi: surfaceXi,
      surfaceSlope: surfaceSlope
    };
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    var r0 = integrateLaneEmden(0);
    var r1 = integrateLaneEmden(1);
    var r5 = integrateLaneEmden(5);

    container.innerHTML =
      '<div class="les-panel" role="region" aria-label="Lane-Emden Polytropic Star Integrator">' +
      '  <h3>Lane-Emden Polytropic Stellar Equilibrium (RK4)</h3>' +
      '  <div class="les-stats">' +
      '    <div>n=0 Surface xi1: <strong>' + r0.surfaceXi.toFixed(5) + '</strong> (exact ' + Math.sqrt(6).toFixed(5) + ')</div>' +
      '    <div>n=1 Surface xi1: <strong>' + r1.surfaceXi.toFixed(5) + '</strong> (exact ' + Math.PI.toFixed(5) + ')</div>' +
      '    <div>n=5 Surface xi1: <strong>' + (r5.surfaceXi === null ? 'Unbounded (finite mass)' : r5.surfaceXi) + '</strong></div>' +
      '  </div>' +
      '</div>';
    return { r0: r0, r1: r1, r5: r5 };
  }

  return {
    integrateLaneEmden: integrateLaneEmden,
    mount: mount
  };
});

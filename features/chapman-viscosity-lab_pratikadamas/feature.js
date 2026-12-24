(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeChapmanViscosityLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KB = 1.380649e-23;

  function computeGasTransport(opts) {
    var options = opts || {};
    var T = options.T !== undefined ? options.T : 300;
    var P = options.P !== undefined ? options.P : 101325;
    var massKg = options.massKg !== undefined ? options.massKg : 6.6335e-26; // Argon
    var diameterM = options.diameterM !== undefined ? options.diameterM : 3.4e-10;

    if (!Number.isFinite(T) || T <= 0) throw new RangeError('Temperature T must be > 0 K');
    if (!Number.isFinite(P) || P <= 0) throw new RangeError('Pressure P must be > 0 Pa');
    if (!Number.isFinite(massKg) || massKg <= 0) throw new RangeError('Particle mass must be > 0 kg');
    if (!Number.isFinite(diameterM) || diameterM <= 0) throw new RangeError('Collision diameter must be > 0 m');

    var d2 = diameterM * diameterM;
    var meanFreePath = (KB * T) / (Math.SQRT2 * Math.PI * d2 * P);
    var viscosity = (5 / (16 * d2)) * Math.sqrt((massKg * KB * T) / Math.PI);
    var cp = (2.5 * KB) / massKg;
    var thermalConductivity = (15 / 4) * (KB / massKg) * viscosity;
    var prandtl = (cp * viscosity) / thermalConductivity;

    return {
      meanFreePath: meanFreePath,
      viscosity: viscosity,
      thermalConductivity: thermalConductivity,
      prandtl: prandtl
    };
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    var res = computeGasTransport({ T: 300, P: 101325 });
    container.innerHTML =
      '<div class="cvl-panel" role="region" aria-label="Chapman-Enskog Gas Viscosity Lab">' +
      '  <h3>Chapman-Enskog Hard-Sphere Gas Transport</h3>' +
      '  <div class="cvl-stats">' +
      '    <div>Mean Free Path: <strong>' + res.meanFreePath.toExponential(3) + ' m</strong></div>' +
      '    <div>Dynamic Viscosity: <strong>' + res.viscosity.toExponential(3) + ' Pa*s</strong></div>' +
      '    <div>Prandtl Number: <strong>' + res.prandtl.toFixed(4) + '</strong></div>' +
      '  </div>' +
      '</div>';
    return res;
  }

  return {
    KB: KB,
    computeGasTransport: computeGasTransport,
    mount: mount
  };
});

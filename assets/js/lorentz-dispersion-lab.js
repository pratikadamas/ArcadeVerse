(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLorentzDispersionLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function evaluateLorentzPermittivity(omega, oscillators, epsInf) {
    if (!Number.isFinite(omega) || omega < 0) {
      throw new RangeError('Frequency omega must be a finite number >= 0');
    }
    var inf = Number.isFinite(epsInf) ? epsInf : 1.0;
    var oscs = Array.isArray(oscillators) ? oscillators : [];
    var epsReal = inf;
    var epsImag = 0;

    for (var i = 0; i < oscs.length; i++) {
      var o = oscs[i];
      if (!o) continue;
      var w0 = o.omega0 || 1;
      var gamma = Math.max(1e-6, o.gamma || 0.1);
      var f = o.strength !== undefined ? o.strength : 1.0;
      var diff = w0 * w0 - omega * omega;
      var gw = gamma * omega;
      var denom = diff * diff + gw * gw;
      var numScale = f * w0 * w0;

      epsReal += (numScale * diff) / denom;
      epsImag += (numScale * gw) / denom;
    }

    return { epsReal: epsReal, epsImag: epsImag };
  }

  function kramersKronigRealFromImag(omegaGrid, epsImagGrid, targetIdx, epsInf) {
    var inf = Number.isFinite(epsInf) ? epsInf : 1.0;
    var w0 = omegaGrid[targetIdx];
    var sum = 0;
    for (var i = 0; i < omegaGrid.length - 1; i++) {
      if (i === targetIdx || i + 1 === targetIdx) continue;
      var wA = omegaGrid[i];
      var wB = omegaGrid[i + 1];
      var dw = wB - wA;
      var fA = (wA * epsImagGrid[i]) / (wA * wA - w0 * w0);
      var fB = (wB * epsImagGrid[i + 1]) / (wB * wB - w0 * w0);
      sum += 0.5 * (fA + fB) * dw;
    }
    return inf + (2 / Math.PI) * sum;
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    var oscs = [
      { omega0: 2.0, gamma: 0.25, strength: 1.5 },
      { omega0: 4.2, gamma: 0.35, strength: 0.9 }
    ];
    var sample = evaluateLorentzPermittivity(2.0, oscs, 1.2);
    container.innerHTML =
      '<div class="ldl-panel" role="region" aria-label="Lorentz Dispersion Lab">' +
      '  <h3>Lorentz Oscillator Dielectric Dispersion</h3>' +
      '  <div class="ldl-stats">At resonance (w=2.0): eps\' = <strong>' + sample.epsReal.toFixed(3) + '</strong> | eps\'\' = <strong>' + sample.epsImag.toFixed(3) + '</strong></div>' +
      '</div>';
    return sample;
  }

  return {
    evaluateLorentzPermittivity: evaluateLorentzPermittivity,
    kramersKronigRealFromImag: kramersKronigRealFromImag,
    mount: mount
  };
});

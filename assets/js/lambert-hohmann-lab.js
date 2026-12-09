/**
 * 2D Orbital Lambert-Problem Targeting & Hohmann Transfer Planner (#2695)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LambertHohmannLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const MU_SUN = 1.3271244e11; // km^3 / s^2

  function hohmannTransfer(r1, r2, mu = MU_SUN) {
    const aTrans = 0.5 * (r1 + r2);
    const v1 = Math.sqrt(mu / r1);
    const v2 = Math.sqrt(mu / r2);
    const vPeri = Math.sqrt(mu * (2 / r1 - 1 / aTrans));
    const vApo = Math.sqrt(mu * (2 / r2 - 1 / aTrans));
    const dv1 = Math.abs(vPeri - v1);
    const dv2 = Math.abs(v2 - vApo);
    const tofSec = Math.PI * Math.sqrt(Math.pow(aTrans, 3) / mu);
    const t2 = 2 * Math.PI * Math.sqrt(Math.pow(r2, 3) / mu);
    const phaseRad = Math.PI * (1 - (2 * tofSec) / t2);
    return { dv1, dv2, totalDv: dv1 + dv2, tofSec, phaseRad, aTrans };
  }

  function orbitalPeriod(a, mu = MU_SUN) {
    return 2 * Math.PI * Math.sqrt(Math.pow(a, 3) / mu);
  }

  function mountLambertLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const res = hohmannTransfer(1.496e8, 2.279e8);
    container.innerHTML = `<div class="lhl-lab"><h2>Hohmann &amp; Lambert Transfer Planner</h2><p>Earth -> Mars total delta-V: ${res.totalDv.toFixed(2)} km/s</p></div>`;
    return res;
  }

  return { MU_SUN, hohmannTransfer, orbitalPeriod, mountLambertLab };
}));

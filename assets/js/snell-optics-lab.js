/**
 * snell-optics-lab.js
 * 2D Ray-Optics Snell Refraction, Fresnel Reflection, Critical-Angle Total
 * Internal Reflection (TIR), and Cauchy Chromatic Dispersion Lab.
 * Pure Vanilla JS / 2D Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

/**
 * Cauchy equation for refractive index n(lambda_um).
 */
function cauchyIndex(lambdaNm, A = 1.5046, B = 0.0042) {
  const um = lambdaNm / 1000;
  return A + B / (um * um);
}

/**
 * Compute refracted direction using Snell's Law: n1 * sin(theta1) = n2 * sin(theta2).
 * Returns { tir: boolean, dir: {x, y}, fresnelR: number }.
 */
function snellRefract(inc, normal, n1, n2) {
  const cosI = -(inc.x * normal.x + inc.y * normal.y);
  const eta = n1 / n2;
  const sinT2 = eta * eta * (1 - cosI * cosI);
  if (sinT2 > 1.0) {
    // Total Internal Reflection
    return {
      tir: true,
      dir: { x: inc.x + 2 * cosI * normal.x, y: inc.y + 2 * cosI * normal.y },
      fresnelR: 1.0
    };
  }
  const cosT = Math.sqrt(1 - sinT2);
  const dir = {
    x: eta * inc.x + (eta * cosI - cosT) * normal.x,
    y: eta * inc.y + (eta * cosI - cosT) * normal.y
  };
  const r0 = Math.pow((n1 - n2) / (n1 + n2), 2);
  const fresnelR = r0 + (1 - r0) * Math.pow(1 - Math.max(0, cosI), 5);
  return { tir: false, dir, fresnelR };
}

/**
 * Thin-lens focal convergence angle: deflection = -y / f.
 */
function thinLensDeflect(yOffset, focalLength) {
  return Math.atan2(-yOffset, focalLength);
}

class SnellOpticsLab {
  constructor(containerId = 'snell-optics-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { cauchyIndex, snellRefract, thinLensDeflect, SnellOpticsLab };
}
if (typeof window !== 'undefined') {
  window.cauchyIndex = cauchyIndex;
  window.snellRefract = snellRefract;
  window.SnellOpticsLab = SnellOpticsLab;
}

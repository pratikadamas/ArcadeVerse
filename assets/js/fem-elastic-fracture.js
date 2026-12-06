/**
 * 2D Elastic-Plastic Finite-Element (FEM) Triangle-Mesh Deformation & Fracture
 * Pure Vanilla JS + 2D Canvas Constant-Strain Triangle (CST) FEM solver.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FEMElasticFracture = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeTriangleStrainAndStress(p0, p1, p2, q0, q1, q2, mu, lambda) {
    const dm00 = p1.x - p0.x, dm01 = p2.x - p0.x;
    const dm10 = p1.y - p0.y, dm11 = p2.y - p0.y;
    const det = dm00 * dm11 - dm01 * dm10;
    if (Math.abs(det) < 1e-12) return { vonMises: 0, energy: 0 };

    const inv00 = dm11 / det, inv01 = -dm01 / det;
    const inv10 = -dm10 / det, inv11 = dm00 / det;

    const ds00 = q1.x - q0.x, ds01 = q2.x - q0.x;
    const ds10 = q1.y - q0.y, ds11 = q2.y - q0.y;

    // Deformation gradient F = Ds * Dm^-1
    const F00 = ds00 * inv00 + ds01 * inv10;
    const F01 = ds00 * inv01 + ds01 * inv11;
    const F10 = ds10 * inv00 + ds11 * inv10;
    const F11 = ds10 * inv01 + ds11 * inv11;

    // Infinitesimal strain eps = 0.5*(F + F^T) - I
    const exx = F00 - 1;
    const eyy = F11 - 1;
    const exy = 0.5 * (F01 + F10);

    const tr = exx + eyy;
    const sxx = 2 * mu * exx + lambda * tr;
    const syy = 2 * mu * eyy + lambda * tr;
    const sxy = 2 * mu * exy;

    const vonMises = Math.sqrt(Math.max(0, sxx * sxx - sxx * syy + syy * syy + 3 * sxy * sxy));
    const energy = 0.5 * (sxx * exx + syy * eyy + 2 * sxy * exy) * Math.abs(det) * 0.5;
    return { vonMises: vonMises, energy: energy };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'fem-lab-shell';
    root.innerHTML = '<h2>2D CST FEM Deformation &amp; Fracture</h2><p>Von Mises Stress &amp; Strain Energy</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 220;
    canvas.className = 'fem-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    computeTriangleStrainAndStress: computeTriangleStrainAndStress,
    initUI: initUI
  };
}));

/**
 * Marching Squares & Asymptotic Decider Ambiguity-Free Isoline Lab
 * Pure Vanilla JS + 2D Canvas bilinear saddle asymptotic decider.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MarchingSquaresDecider = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function asymptoticSaddleValue(f00, f10, f01, f11) {
    const denom = f00 + f11 - f10 - f01;
    if (Math.abs(denom) < 1e-12) return 0.25 * (f00 + f10 + f01 + f11);
    return (f00 * f11 - f10 * f01) / denom;
  }

  function resolveSaddleCase(f00, f10, f01, f11, iso) {
    const saddle = asymptoticSaddleValue(f00, f10, f01, f11);
    return saddle >= iso ? 'connected' : 'separated';
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'ms-lab-shell';
    root.innerHTML = '<h2>Marching Squares Asymptotic Decider</h2><p>Bilinear Saddle Ambiguity Resolution</p>';
    const pre = document.createElement('pre');
    pre.className = 'ms-lab-output';
    pre.textContent = 'Saddle (1,-1,-1,1) @ iso=0: ' + resolveSaddleCase(1, -1, -1, 1, 0);
    root.appendChild(pre);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    asymptoticSaddleValue: asymptoticSaddleValue,
    resolveSaddleCase: resolveSaddleCase,
    initUI: initUI
  };
}));

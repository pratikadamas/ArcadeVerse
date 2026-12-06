/**
 * Interactive NURBS Rational B-Spline Weight & Knot-Vector Curve Workbench
 * Pure Vanilla JS + 2D Canvas Cox-de Boor rational basis evaluator.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NURBSCurveWorkbench = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function coxDeBoor(i, p, u, knots) {
    if (p === 0) {
      return (u >= knots[i] && u < knots[i + 1]) || (u === knots[knots.length - 1] && u >= knots[i] && u <= knots[i + 1] && knots[i] < knots[i + 1]) ? 1 : 0;
    }
    const d1 = knots[i + p] - knots[i];
    const d2 = knots[i + p + 1] - knots[i + 1];
    const c1 = d1 > 1e-12 ? ((u - knots[i]) / d1) * coxDeBoor(i, p - 1, u, knots) : 0;
    const c2 = d2 > 1e-12 ? ((knots[i + p + 1] - u) / d2) * coxDeBoor(i + 1, p - 1, u, knots) : 0;
    return c1 + c2;
  }

  function rationalBasis(controlPoints, weights, degree, u, knots) {
    const n = controlPoints.length;
    const N = new Float64Array(n);
    let denom = 0;
    for (let i = 0; i < n; i++) {
      const b = coxDeBoor(i, degree, u, knots) * weights[i];
      N[i] = b;
      denom += b;
    }
    const R = new Float64Array(n);
    if (denom > 1e-12) {
      for (let i = 0; i < n; i++) R[i] = N[i] / denom;
    }
    return R;
  }

  function evalNURBS(controlPoints, weights, degree, u, knots) {
    const R = rationalBasis(controlPoints, weights, degree, u, knots);
    let x = 0, y = 0;
    for (let i = 0; i < controlPoints.length; i++) {
      x += R[i] * controlPoints[i].x;
      y += R[i] * controlPoints[i].y;
    }
    return { x: x, y: y, R: R };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'nurbs-lab-shell';
    root.innerHTML = '<h2>NURBS Rational B-Spline Workbench</h2><p>Cox-de Boor Basis &amp; Rational Weights</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 240;
    canvas.className = 'nurbs-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);

    const pts = [{ x: 60, y: 200 }, { x: 60, y: 40 }, { x: 220, y: 40 }];
    const w = [1, Math.SQRT1_2, 1];
    const knots = [0, 0, 0, 1, 1, 1];
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#58a6ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const pt = evalNURBS(pts, w, 2, i / 40, knots);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    return { render: function () {} };
  }

  return {
    coxDeBoor: coxDeBoor,
    rationalBasis: rationalBasis,
    evalNURBS: evalNURBS,
    initUI: initUI
  };
}));

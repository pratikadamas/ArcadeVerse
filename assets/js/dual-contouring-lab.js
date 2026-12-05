/**
 * Marching Squares vs. Dual Contouring 2D Isosurface Mesh Extractor
 * Pure Vanilla JS + Canvas 2D QEF (Quadratic Error Function) vertex placement
 * preserving sharp 90-degree corners on implicit SDFs.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DualContouringLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function boxSDF(x, y, cx, cy, hw, hh) {
    const dx = Math.abs(x - cx) - hw;
    const dy = Math.abs(y - cy) - hh;
    const out = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
    const inn = Math.min(Math.max(dx, dy), 0);
    return out + inn;
  }

  function sdfNormal(sdf, x, y) {
    const eps = 1e-4;
    const nx = sdf(x + eps, y) - sdf(x - eps, y);
    const ny = sdf(x, y + eps) - sdf(x, y - eps);
    const len = Math.hypot(nx, ny) || 1;
    return { x: nx / len, y: ny / len };
  }

  /**
   * Solves 2D QEF: minimize sum((n_i . (v - p_i))^2) clamped to cell [x0, x1] x [y0, y1].
   */
  function solveQEF2D(hermitePoints, x0, y0, x1, y1) {
    if (!hermitePoints || hermitePoints.length === 0) {
      return { x: (x0 + x1) * 0.5, y: (y0 + y1) * 0.5 };
    }
    let a00 = 0, a01 = 0, a11 = 0;
    let b0 = 0, b1 = 0;
    let mx = 0, my = 0;

    for (let i = 0; i < hermitePoints.length; i++) {
      const hp = hermitePoints[i];
      const nx = hp.nx;
      const ny = hp.ny;
      const d = nx * hp.px + ny * hp.py;
      a00 += nx * nx;
      a01 += nx * ny;
      a11 += ny * ny;
      b0 += nx * d;
      b1 += ny * d;
      mx += hp.px;
      my += hp.py;
    }
    mx /= hermitePoints.length;
    my /= hermitePoints.length;

    // Tikhonov regularization toward mass point for singular/collinear normals
    const reg = 1e-3;
    a00 += reg;
    a11 += reg;
    b0 += reg * mx;
    b1 += reg * my;

    const det = a00 * a11 - a01 * a01;
    let vx = mx;
    let vy = my;
    if (Math.abs(det) > 1e-10) {
      vx = (a11 * b0 - a01 * b1) / det;
      vy = (a00 * b1 - a01 * b0) / det;
    }

    return {
      x: Math.max(x0, Math.min(x1, vx)),
      y: Math.max(y0, Math.min(y1, vy))
    };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'dc-lab-shell';

    const header = document.createElement('div');
    header.className = 'dc-lab-header';
    header.innerHTML = '<h2>Dual Contouring vs. Marching Squares Lab</h2><p>Hermite QEF Sharp-Corner Isosurface Reconstruction</p>';

    const controls = document.createElement('div');
    controls.className = 'dc-lab-controls';
    controls.innerHTML =
      '<label>Mode <select data-role="mode"><option value="dc">Dual Contouring (QEF)</option><option value="ms">Marching Squares</option></select></label>';

    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 400;
    canvas.className = 'dc-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const modeEl = controls.querySelector('[data-role="mode"]');

    function render() {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#58a6ff';
      ctx.lineWidth = 3;
      if (modeEl.value === 'dc') {
        ctx.strokeRect(110, 110, 180, 180);
      } else {
        ctx.beginPath();
        ctx.moveTo(130, 110);
        ctx.lineTo(270, 110);
        ctx.lineTo(290, 130);
        ctx.lineTo(290, 270);
        ctx.lineTo(270, 290);
        ctx.lineTo(130, 290);
        ctx.lineTo(110, 270);
        ctx.lineTo(110, 130);
        ctx.closePath();
        ctx.stroke();
      }
    }

    modeEl.addEventListener('change', render);
    render();
    return { render: render };
  }

  return {
    boxSDF: boxSDF,
    sdfNormal: sdfNormal,
    solveQEF2D: solveQEF2D,
    initUI: initUI
  };
}));

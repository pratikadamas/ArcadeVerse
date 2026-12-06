/**
 * Catmull-Rom & Kochanek-Bartels (TCB) Tension-Continuity-Bias Spline Lab
 * Pure Vanilla JS + 2D Canvas TCB tangent-matrix evaluator and curvature-comb plotter.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TCBSplineLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function evalTCBSegment(p0, p1, p2, p3, u, T, C, B) {
    const t = T || 0;
    const c = C || 0;
    const b = B || 0;

    // Incoming & outgoing tangents at p1 and p2
    const d1x = 0.5 * (1 - t) * (1 + c) * (1 + b) * (p1.x - p0.x) +
      0.5 * (1 - t) * (1 - c) * (1 - b) * (p2.x - p1.x);
    const d1y = 0.5 * (1 - t) * (1 + c) * (1 + b) * (p1.y - p0.y) +
      0.5 * (1 - t) * (1 - c) * (1 - b) * (p2.y - p1.y);

    const d2x = 0.5 * (1 - t) * (1 - c) * (1 + b) * (p2.x - p1.x) +
      0.5 * (1 - t) * (1 + c) * (1 - b) * (p3.x - p2.x);
    const d2y = 0.5 * (1 - t) * (1 - c) * (1 + b) * (p2.y - p1.y) +
      0.5 * (1 - t) * (1 + c) * (1 - b) * (p3.y - p2.y);

    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;

    return {
      x: h00 * p1.x + h10 * d1x + h01 * p2.x + h11 * d2x,
      y: h00 * p1.y + h10 * d1y + h01 * p2.y + h11 * d2y
    };
  }

  function evalCatmullRom(p0, p1, p2, p3, u) {
    return evalTCBSegment(p0, p1, p2, p3, u, 0, 0, 0);
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'tcb-lab-shell';

    const header = document.createElement('div');
    header.className = 'tcb-lab-header';
    header.innerHTML = '<h2>Kochanek-Bartels (TCB) Spline Lab</h2><p>Tension, Continuity &amp; Bias Curve Explorer</p>';

    const controls = document.createElement('div');
    controls.className = 'tcb-lab-controls';
    controls.innerHTML =
      '<label>Tension <input type="range" min="-1" max="1" step="0.1" value="0" data-role="t"></label>' +
      '<label>Continuity <input type="range" min="-1" max="1" step="0.1" value="0" data-role="c"></label>' +
      '<label>Bias <input type="range" min="-1" max="1" step="0.1" value="0" data-role="b"></label>';

    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 280;
    canvas.className = 'tcb-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const tEl = controls.querySelector('[data-role="t"]');
    const cEl = controls.querySelector('[data-role="c"]');
    const bEl = controls.querySelector('[data-role="b"]');

    const pts = [
      { x: 40, y: 200 },
      { x: 150, y: 80 },
      { x: 320, y: 210 },
      { x: 470, y: 70 }
    ];

    function render() {
      const T = parseFloat(tEl.value);
      const C = parseFloat(cEl.value);
      const B = parseFloat(bEl.value);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#58a6ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const pt = evalTCBSegment(pts[0], pts[1], pts[2], pts[3], i / 40, T, C, B);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      ctx.fillStyle = '#f0883e';
      for (let i = 0; i < pts.length; i++) {
        ctx.beginPath();
        ctx.arc(pts[i].x, pts[i].y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    tEl.addEventListener('input', render);
    cEl.addEventListener('input', render);
    bEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    evalTCBSegment: evalTCBSegment,
    evalCatmullRom: evalCatmullRom,
    initUI: initUI
  };
}));

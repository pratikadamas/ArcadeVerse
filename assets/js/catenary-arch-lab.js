/**
 * Catenary Arch & Masonry Thrust-Line Equilibrium Lab
 * Pure Vanilla JS + Canvas 2D solver for catenary curve a * cosh(x / a),
 * arc length L = 2 * a * sinh(w / (2a)), and middle-third thrust-line stability.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CatenaryArchLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function catenaryY(x, a) {
    return a * Math.cosh(x / a);
  }

  function catenaryArcLength(width, a) {
    return 2 * a * Math.sinh(width / (2 * a));
  }

  function invertedArchY(x, a, spanWidth, crownHeight) {
    const yCrown = catenaryY(0, a);
    return crownHeight - (catenaryY(x, a) - yCrown);
  }

  function evaluateThrustLineStability(archPoints, thickness) {
    const halfMiddleThird = thickness / 6;
    let maxEccentricity = 0;
    let collapsed = false;
    for (let i = 0; i < archPoints.length; i++) {
      const pt = archPoints[i];
      const ecc = Math.abs(pt.thrustY - pt.centerY);
      if (ecc > maxEccentricity) maxEccentricity = ecc;
      if (ecc > halfMiddleThird) {
        collapsed = true;
      }
    }
    return {
      stable: !collapsed,
      maxEccentricity: maxEccentricity,
      limit: halfMiddleThird
    };
  }

  function buildArchProfile(spanWidth, a, crownHeight, thickness, segments) {
    const n = segments || 24;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n - 0.5;
      const x = t * spanWidth;
      const centerY = invertedArchY(x, a, spanWidth, crownHeight);
      const thrustY = centerY; // Pure catenary arch has thrust line along centerline
      pts.push({
        x: x,
        centerY: centerY,
        thrustY: thrustY,
        upperY: centerY + thickness * 0.5,
        lowerY: centerY - thickness * 0.5
      });
    }
    return pts;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'catenary-lab-shell';

    const header = document.createElement('div');
    header.className = 'catenary-lab-header';
    header.innerHTML = '<h2>Catenary Arch &amp; Thrust-Line Lab</h2><p>Hooke\'s Hanging Chain &amp; Middle-Third Stability</p>';

    const controls = document.createElement('div');
    controls.className = 'catenary-lab-controls';
    controls.innerHTML =
      '<label>Parameter a <input type="range" min="1.5" max="6" step="0.1" value="3.0" data-role="param-a"></label>' +
      '<span class="catenary-status" data-role="status">Stable</span>';

    const canvas = document.createElement('canvas');
    canvas.width = 500;
    canvas.height = 340;
    canvas.className = 'catenary-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const slider = controls.querySelector('[data-role="param-a"]');
    const statusEl = controls.querySelector('[data-role="status"]');

    function render() {
      const a = parseFloat(slider.value);
      const span = 6.0;
      const pts = buildArchProfile(span, a, 3.2, 0.45, 32);
      const stab = evaluateThrustLineStability(pts, 0.45);
      const arcLen = catenaryArcLength(span, a);

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      function toC(wx, wy) {
        return {
          x: canvas.width * 0.5 + wx * 60,
          y: canvas.height - 40 - wy * 60
        };
      }

      ctx.strokeStyle = '#8b949e';
      ctx.lineWidth = 10;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = toC(pts[i].x, pts[i].centerY);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      ctx.strokeStyle = stab.stable ? '#3fb950' : '#f85149';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = toC(pts[i].x, pts[i].thrustY);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      statusEl.textContent = 'L=' + arcLen.toFixed(2) + ' | ' + (stab.stable ? 'Stable' : 'Collapse');
    }

    slider.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    catenaryY: catenaryY,
    catenaryArcLength: catenaryArcLength,
    invertedArchY: invertedArchY,
    evaluateThrustLineStability: evaluateThrustLineStability,
    buildArchProfile: buildArchProfile,
    initUI: initUI
  };
}));

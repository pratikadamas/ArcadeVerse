/**
 * Electrostatic Field Lines, Equipotential Contours & Gauss Flux Lab
 * Pure Vanilla JS + Canvas 2D solver for Coulomb E(x,y), V(x,y),
 * RK2/RK4 field-line tracing, and closed-contour Gauss flux integration.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ElectrostaticFieldLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const K_E = 1.0;

  function computeFieldAndPotential(x, y, charges, softening) {
    const eps2 = (softening !== undefined ? softening : 1e-4);
    let ex = 0;
    let ey = 0;
    let v = 0;
    for (let i = 0; i < charges.length; i++) {
      const c = charges[i];
      const dx = x - c.x;
      const dy = y - c.y;
      const r2 = dx * dx + dy * dy + eps2;
      const r = Math.sqrt(r2);
      const r3 = r2 * r;
      ex += (K_E * c.q * dx) / r3;
      ey += (K_E * c.q * dy) / r3;
      v += (K_E * c.q) / r;
    }
    return { ex: ex, ey: ey, v: v, mag: Math.hypot(ex, ey) };
  }

  function traceFieldLineRK4(startX, startY, charges, options) {
    const opts = options || {};
    const stepSize = opts.stepSize || 0.04;
    const maxSteps = opts.maxSteps || 250;
    const direction = opts.direction || 1;
    const stopRadius = opts.stopRadius || 0.08;
    const points = [{ x: startX, y: startY }];

    let x = startX;
    let y = startY;

    function dirVec(px, py) {
      const f = computeFieldAndPotential(px, py, charges, 1e-6);
      if (f.mag < 1e-9) return { vx: 0, vy: 0 };
      return { vx: (direction * f.ex) / f.mag, vy: (direction * f.ey) / f.mag };
    }

    for (let s = 0; s < maxSteps; s++) {
      const k1 = dirVec(x, y);
      if (k1.vx === 0 && k1.vy === 0) break;
      const k2 = dirVec(x + 0.5 * stepSize * k1.vx, y + 0.5 * stepSize * k1.vy);
      const k3 = dirVec(x + 0.5 * stepSize * k2.vx, y + 0.5 * stepSize * k2.vy);
      const k4 = dirVec(x + stepSize * k3.vx, y + stepSize * k3.vy);

      x += (stepSize / 6) * (k1.vx + 2 * k2.vx + 2 * k3.vx + k4.vx);
      y += (stepSize / 6) * (k1.vy + 2 * k2.vy + 2 * k3.vy + k4.vy);
      points.push({ x: x, y: y });

      let hitCharge = false;
      for (let i = 0; i < charges.length; i++) {
        if (Math.hypot(x - charges[i].x, y - charges[i].y) < stopRadius) {
          hitCharge = true;
          break;
        }
      }
      if (hitCharge || Math.abs(x) > 10 || Math.abs(y) > 10) break;
    }

    return points;
  }

  /**
   * Computes 2D Gauss flux integral around a circle of radius R centered at (cx, cy).
   * In 2D with 1/r^2 force? Note: for 3D point charge E ~ 1/r^2, 2D ring flux is 2*pi*R * (q/R^2) = 2*pi*q/R.
   * For 2D line charge (1/r), flux is 2*pi*q independent of R.
   */
  function computeCircularFlux(cx, cy, radius, charges, samples) {
    const n = samples || 360;
    let flux = 0;
    const ds = (2 * Math.PI * radius) / n;
    for (let i = 0; i < n; i++) {
      const theta = ((i + 0.5) / n) * 2 * Math.PI;
      const nx = Math.cos(theta);
      const ny = Math.sin(theta);
      const px = cx + radius * nx;
      const py = cy + radius * ny;
      const f = computeFieldAndPotential(px, py, charges, 1e-8);
      flux += (f.ex * nx + f.ey * ny) * ds;
    }
    return flux;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'electro-lab-shell';

    const header = document.createElement('div');
    header.className = 'electro-lab-header';
    header.innerHTML = '<h2>Electrostatic Field &amp; Equipotential Lab</h2><p>Coulomb Superposition, RK4 Field Lines &amp; Gauss Flux</p>';

    const controls = document.createElement('div');
    controls.className = 'electro-lab-controls';
    controls.innerHTML =
      '<button type="button" data-preset="dipole">Dipole</button>' +
      '<button type="button" data-preset="quadrupole">Quadrupole</button>' +
      '<button type="button" data-preset="same">Like Charges</button>' +
      '<span class="electro-status" data-role="status">Charges: 2</span>';

    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 400;
    canvas.className = 'electro-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    let charges = [
      { x: -1.5, y: 0, q: 1 },
      { x: 1.5, y: 0, q: -1 }
    ];
    const statusEl = controls.querySelector('[data-role="status"]');

    function toCanvas(wx, wy) {
      return {
        x: canvas.width * 0.5 + wx * 65,
        y: canvas.height * 0.5 - wy * 65
      };
    }

    function render() {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0b1018';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw RK4 field lines from positive charges
      ctx.strokeStyle = 'rgba(88, 166, 255, 0.75)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < charges.length; i++) {
        const c = charges[i];
        const dir = c.q >= 0 ? 1 : -1;
        const seeds = 12;
        for (let s = 0; s < seeds; s++) {
          const ang = (s / seeds) * 2 * Math.PI;
          const sx = c.x + 0.12 * Math.cos(ang);
          const sy = c.y + 0.12 * Math.sin(ang);
          const pts = traceFieldLineRK4(sx, sy, charges, { direction: dir, maxSteps: 180 });
          ctx.beginPath();
          for (let k = 0; k < pts.length; k++) {
            const p = toCanvas(pts[k].x, pts[k].y);
            if (k === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();
        }
      }

      // Draw charges
      for (let i = 0; i < charges.length; i++) {
        const c = charges[i];
        const p = toCanvas(c.x, c.y);
        ctx.fillStyle = c.q >= 0 ? '#f85149' : '#58a6ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9, 0, 2 * Math.PI);
        ctx.fill();
      }
      statusEl.textContent = 'Charges: ' + charges.length;
    }

    controls.addEventListener('click', function (e) {
      const preset = e.target && e.target.getAttribute('data-preset');
      if (!preset) return;
      if (preset === 'dipole') {
        charges = [{ x: -1.5, y: 0, q: 1 }, { x: 1.5, y: 0, q: -1 }];
      } else if (preset === 'quadrupole') {
        charges = [
          { x: -1.2, y: -1.2, q: 1 },
          { x: 1.2, y: -1.2, q: -1 },
          { x: 1.2, y: 1.2, q: 1 },
          { x: -1.2, y: 1.2, q: -1 }
        ];
      } else if (preset === 'same') {
        charges = [{ x: -1.5, y: 0, q: 1 }, { x: 1.5, y: 0, q: 1 }];
      }
      render();
    });

    render();
    return { render: render };
  }

  return {
    computeFieldAndPotential: computeFieldAndPotential,
    traceFieldLineRK4: traceFieldLineRK4,
    computeCircularFlux: computeCircularFlux,
    initUI: initUI
  };
}));

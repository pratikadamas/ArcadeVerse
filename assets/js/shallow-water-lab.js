/**
 * 1D/2D Shallow-Water Saint-Venant Equations & Dam-Break Wave Simulator
 * Pure Vanilla JS + 2D Canvas Lax-Friedrichs finite-volume height-momentum solver.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ShallowWaterLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createShallowWater(n, damBreak) {
    const h = new Float64Array(n);
    const hu = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      h[i] = damBreak ? (i < n / 2 ? 2.0 : 0.5) : 1.0;
    }
    return { n: n, h: h, hu: hu, g: 9.81, dx: 1.0 };
  }

  function stepLaxFriedrichs(sim, dt) {
    const n = sim.n;
    const h = sim.h;
    const hu = sim.hu;
    const g = sim.g;
    const dx = sim.dx;

    const nextH = new Float64Array(n);
    const nextHu = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      const iL = i === 0 ? 0 : i - 1;
      const iR = i === n - 1 ? n - 1 : i + 1;

      const hL = h[iL], hR = h[iR];
      const huL = i === 0 ? -hu[0] : hu[iL];
      const huR = i === n - 1 ? -hu[n - 1] : hu[iR];

      const uL = hL > 1e-6 ? huL / hL : 0;
      const uR = hR > 1e-6 ? huR / hR : 0;

      const f1L = huL, f1R = huR;
      const f2L = huL * uL + 0.5 * g * hL * hL;
      const f2R = huR * uR + 0.5 * g * hR * hR;

      nextH[i] = 0.5 * (hL + hR) - (dt / (2 * dx)) * (f1R - f1L);
      nextHu[i] = 0.5 * (huL + huR) - (dt / (2 * dx)) * (f2R - f2L);
    }

    sim.h = nextH;
    sim.hu = nextHu;
  }

  function totalMass(sim) {
    let sum = 0;
    for (let i = 0; i < sim.n; i++) sum += sim.h[i];
    return sum * sim.dx;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'sw-lab-shell';

    const header = document.createElement('div');
    header.className = 'sw-lab-header';
    header.innerHTML = '<h2>Shallow-Water Saint-Venant Dam-Break Lab</h2><p>Lax-Friedrichs Finite-Volume Height-Momentum Solver</p>';

    const controls = document.createElement('div');
    controls.className = 'sw-lab-controls';
    controls.innerHTML =
      '<button type="button" data-action="step">Step</button>' +
      '<button type="button" data-action="reset">Reset Dam</button>';

    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 240;
    canvas.className = 'sw-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    let sim = createShallowWater(100, true);

    function render() {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = 'rgba(88, 166, 255, 0.7)';
      ctx.beginPath();
      ctx.moveTo(0, canvas.height);
      for (let i = 0; i < sim.n; i++) {
        const x = (i / (sim.n - 1)) * canvas.width;
        const y = canvas.height - sim.h[i] * 80;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(canvas.width, canvas.height);
      ctx.closePath();
      ctx.fill();
    }

    controls.addEventListener('click', function (e) {
      const action = e.target && e.target.getAttribute('data-action');
      if (action === 'reset') sim = createShallowWater(100, true);
      else if (action === 'step') {
        for (let k = 0; k < 5; k++) stepLaxFriedrichs(sim, 0.05);
      }
      render();
    });

    render();
    return { render: render };
  }

  return {
    createShallowWater: createShallowWater,
    stepLaxFriedrichs: stepLaxFriedrichs,
    totalMass: totalMass,
    initUI: initUI
  };
}));

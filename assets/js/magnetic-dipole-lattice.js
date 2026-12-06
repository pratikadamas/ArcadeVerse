/**
 * 2D Magnetic Dipole-Dipole Torque & Hysteresis Domain Alignment Lab
 * Pure Vanilla JS + 2D Canvas Ising/XY Metropolis-Langevin ferromagnet simulator.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MagneticDipoleLattice = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createLattice(n, seed) {
    const spins = new Int8Array(n * n);
    let s = (seed >>> 0) || 42;
    function rand() {
      s = (1664525 * s + 1013904223) >>> 0;
      return s / 4294967296;
    }
    for (let i = 0; i < spins.length; i++) {
      spins[i] = rand() < 0.5 ? 1 : -1;
    }
    return { n: n, spins: spins, J: 1.0, H: 0.0, T: 1.5, rand: rand };
  }

  function stepMetropolis(lat, sweeps) {
    const n = lat.n;
    const s = lat.spins;
    const numSweeps = sweeps || 1;
    const beta = 1.0 / Math.max(0.05, lat.T);

    for (let sw = 0; sw < numSweeps; sw++) {
      for (let i = 0; i < n * n; i++) {
        const idx = Math.floor(lat.rand() * n * n);
        const x = idx % n;
        const y = Math.floor(idx / n);
        const sumNeighbors =
          s[y * n + ((x + 1) % n)] +
          s[y * n + ((x - 1 + n) % n)] +
          s[((y + 1) % n) * n + x] +
          s[((y - 1 + n) % n) * n + x];
        const dE = 2 * s[idx] * (lat.J * sumNeighbors + lat.H);
        if (dE <= 0 || lat.rand() < Math.exp(-beta * dE)) {
          s[idx] = -s[idx];
        }
      }
    }
  }

  function magnetization(lat) {
    let sum = 0;
    for (let i = 0; i < lat.spins.length; i++) sum += lat.spins[i];
    return sum / lat.spins.length;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'mag-lab-shell';

    const header = document.createElement('div');
    header.className = 'mag-lab-header';
    header.innerHTML = '<h2>2D Magnetic Dipole &amp; Hysteresis Lab</h2><p>Ising Ferromagnet &amp; Curie-Temperature Disordering</p>';

    const controls = document.createElement('div');
    controls.className = 'mag-lab-controls';
    controls.innerHTML =
      '<label>Field H <input type="range" min="-2" max="2" step="0.1" value="0.5" data-role="h"></label>' +
      '<label>Temp T <input type="range" min="0.5" max="5" step="0.1" value="1.5" data-role="t"></label>';

    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 240;
    canvas.className = 'mag-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const hEl = controls.querySelector('[data-role="h"]');
    const tEl = controls.querySelector('[data-role="t"]');
    const lat = createLattice(24, 99);

    function render() {
      lat.H = parseFloat(hEl.value);
      lat.T = parseFloat(tEl.value);
      stepMetropolis(lat, 2);

      const ctx = canvas.getContext('2d');
      const cell = canvas.width / lat.n;
      for (let y = 0; y < lat.n; y++) {
        for (let x = 0; x < lat.n; x++) {
          ctx.fillStyle = lat.spins[y * lat.n + x] > 0 ? '#58a6ff' : '#f85149';
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }

    hEl.addEventListener('input', render);
    tEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    createLattice: createLattice,
    stepMetropolis: stepMetropolis,
    magnetization: magnetization,
    initUI: initUI
  };
}));

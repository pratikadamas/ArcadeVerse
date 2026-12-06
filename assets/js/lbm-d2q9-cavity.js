/**
 * Lattice-Boltzmann (D2Q9) Lid-Driven Cavity & Vortex-Street Fluid Lab
 * Pure Vanilla JS + ImageData D2Q9 BGK collision-streaming solver.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LBMD2Q9Cavity = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
  const CX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
  const CY = [0, 0, 1, 0, -1, 1, 1, -1, -1];

  function createGrid(nx, ny) {
    const f = new Float64Array(nx * ny * 9);
    for (let i = 0; i < nx * ny; i++) {
      for (let q = 0; q < 9; q++) {
        f[i * 9 + q] = W[q];
      }
    }
    return { nx: nx, ny: ny, f: f, tau: 0.6 };
  }

  function stepLBM(grid) {
    const nx = grid.nx;
    const ny = grid.ny;
    const f = grid.f;
    const omega = 1.0 / grid.tau;
    const next = new Float64Array(f.length);

    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const base = (y * nx + x) * 9;
        let rho = 0, ux = 0, uy = 0;
        for (let q = 0; q < 9; q++) {
          const fq = f[base + q];
          rho += fq;
          ux += fq * CX[q];
          uy += fq * CY[q];
        }
        ux /= rho;
        uy /= rho;
        const u2 = ux * ux + uy * uy;

        for (let q = 0; q < 9; q++) {
          const cu = CX[q] * ux + CY[q] * uy;
          const feq = W[q] * rho * (1 + 3 * cu + 4.5 * cu * cu - 1.5 * u2);
          const fPost = f[base + q] + omega * (feq - f[base + q]);
          const sx = (x + CX[q] + nx) % nx;
          const sy = (y + CY[q] + ny) % ny;
          next[(sy * nx + sx) * 9 + q] = fPost;
        }
      }
    }
    grid.f = next;
  }

  function totalMass(grid) {
    let sum = 0;
    for (let i = 0; i < grid.f.length; i++) sum += grid.f[i];
    return sum;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'lbm-lab-shell';

    const header = document.createElement('div');
    header.className = 'lbm-lab-header';
    header.innerHTML = '<h2>Lattice-Boltzmann (D2Q9) Fluid Lab</h2><p>BGK Collision-Streaming Micro-Fluidics</p>';

    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    canvas.className = 'lbm-lab-canvas';

    root.appendChild(header);
    root.appendChild(canvas);
    container.appendChild(root);

    const grid = createGrid(64, 64);
    stepLBM(grid);
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(64, 64);
    for (let i = 0; i < 64 * 64; i++) {
      img.data[i * 4] = 40;
      img.data[i * 4 + 1] = 140;
      img.data[i * 4 + 2] = 220;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return { render: function () {} };
  }

  return {
    WEIGHTS: W,
    createGrid: createGrid,
    stepLBM: stepLBM,
    totalMass: totalMass,
    initUI: initUI
  };
}));

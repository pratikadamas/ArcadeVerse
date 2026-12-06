/**
 * Reaction-Diffusion Schnakenberg & Brusselator Turing-Pattern Morphogenesis
 * Pure Vanilla JS + ImageData 2D Laplacian PDE solver.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BrusselatorTuringLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createGrid(size, A, B) {
    const u = new Float64Array(size * size).fill(A);
    const v = new Float64Array(size * size).fill(B / A);
    return { size: size, u: u, v: v, A: A, B: B, Du: 0.16, Dv: 0.08 };
  }

  function stepBrusselator(sim, dt) {
    const N = sim.size;
    const u = sim.u, v = sim.v;
    const nextU = new Float64Array(N * N);
    const nextV = new Float64Array(N * N);

    for (let y = 0; y < N; y++) {
      const ym = (y - 1 + N) % N;
      const yp = (y + 1) % N;
      for (let x = 0; x < N; x++) {
        const xm = (x - 1 + N) % N;
        const xp = (x + 1) % N;
        const idx = y * N + x;
        const ui = u[idx], vi = v[idx];

        const lapU = u[y * N + xm] + u[y * N + xp] + u[ym * N + x] + u[yp * N + x] - 4 * ui;
        const lapV = v[y * N + xm] + v[y * N + xp] + v[ym * N + x] + v[yp * N + x] - 4 * vi;

        const u2v = ui * ui * vi;
        const du = sim.Du * lapU + sim.A - (sim.B + 1) * ui + u2v;
        const dv = sim.Dv * lapV + sim.B * ui - u2v;

        nextU[idx] = ui + dt * du;
        nextV[idx] = vi + dt * dv;
      }
    }
    sim.u = nextU;
    sim.v = nextV;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'bruss-lab-shell';
    root.innerHTML = '<h2>Brusselator Turing-Pattern Lab</h2><p>2D Reaction-Diffusion Morphogenesis</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    canvas.className = 'bruss-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);

    const sim = createGrid(64, 2.0, 4.5);
    sim.u[32 * 64 + 32] += 0.2;
    for (let k = 0; k < 20; k++) stepBrusselator(sim, 0.05);

    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(64, 64);
    for (let i = 0; i < 64 * 64; i++) {
      const c = Math.max(0, Math.min(255, Math.round(sim.u[i] * 80)));
      img.data[i * 4] = c;
      img.data[i * 4 + 1] = 160;
      img.data[i * 4 + 2] = 255 - c;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return { render: function () {} };
  }

  return {
    createGrid: createGrid,
    stepBrusselator: stepBrusselator,
    initUI: initUI
  };
}));

/**
 * 2D Eulerian Smoke & Vorticity-Confinement Jos Stam Stable-Fluids Lab (#2359)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.StableFluidsSmoke = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function createFluidSolver(N = 32, diff = 0.0001, visc = 0.0001) {
    const size = (N + 2) * (N + 2);
    const u = new Float32Array(size);
    const v = new Float32Array(size);
    const uPrev = new Float32Array(size);
    const vPrev = new Float32Array(size);
    const dens = new Float32Array(size);
    const densPrev = new Float32Array(size);

    const IX = (x, y) => x + (N + 2) * y;

    function setBnd(b, x) {
      for (let i = 1; i <= N; i++) {
        x[IX(0, i)] = b === 1 ? -x[IX(1, i)] : x[IX(1, i)];
        x[IX(N + 1, i)] = b === 1 ? -x[IX(N, i)] : x[IX(N, i)];
        x[IX(i, 0)] = b === 2 ? -x[IX(i, 1)] : x[IX(i, 1)];
        x[IX(i, N + 1)] = b === 2 ? -x[IX(i, N)] : x[IX(i, N)];
      }
      x[IX(0, 0)] = 0.5 * (x[IX(1, 0)] + x[IX(0, 1)]);
      x[IX(0, N + 1)] = 0.5 * (x[IX(1, N + 1)] + x[IX(0, N)]);
      x[IX(N + 1, 0)] = 0.5 * (x[IX(N, 0)] + x[IX(N + 1, 1)]);
      x[IX(N + 1, N + 1)] = 0.5 * (x[IX(N, N + 1)] + x[IX(N + 1, N)]);
    }

    function linSolve(b, x, x0, a, c) {
      for (let k = 0; k < 12; k++) {
        for (let j = 1; j <= N; j++) {
          for (let i = 1; i <= N; i++) {
            x[IX(i, j)] = (x0[IX(i, j)] + a * (x[IX(i - 1, j)] + x[IX(i + 1, j)] + x[IX(i, j - 1)] + x[IX(i, j + 1)])) / c;
          }
        }
        setBnd(b, x);
      }
    }

    function diffuse(b, x, x0, d, dt) {
      const a = dt * d * N * N;
      linSolve(b, x, x0, a, 1 + 4 * a);
    }

    function advect(b, d, d0, velU, velV, dt) {
      const dt0 = dt * N;
      for (let j = 1; j <= N; j++) {
        for (let i = 1; i <= N; i++) {
          let x = Math.max(0.5, Math.min(N + 0.5, i - dt0 * velU[IX(i, j)]));
          let y = Math.max(0.5, Math.min(N + 0.5, j - dt0 * velV[IX(i, j)]));
          const i0 = Math.floor(x), i1 = i0 + 1;
          const j0 = Math.floor(y), j1 = j0 + 1;
          const s1 = x - i0, s0 = 1 - s1;
          const t1 = y - j0, t0 = 1 - t1;
          d[IX(i, j)] =
            s0 * (t0 * d0[IX(i0, j0)] + t1 * d0[IX(i0, j1)]) +
            s1 * (t0 * d0[IX(i1, j0)] + t1 * d0[IX(i1, j1)]);
        }
      }
      setBnd(b, d);
    }

    function project(velU, velV, p, div) {
      for (let j = 1; j <= N; j++) {
        for (let i = 1; i <= N; i++) {
          div[IX(i, j)] = -0.5 * (velU[IX(i + 1, j)] - velU[IX(i - 1, j)] + velV[IX(i, j + 1)] - velV[IX(i, j - 1)]) / N;
          p[IX(i, j)] = 0;
        }
      }
      setBnd(0, div);
      setBnd(0, p);
      linSolve(0, p, div, 1, 4);
      for (let j = 1; j <= N; j++) {
        for (let i = 1; i <= N; i++) {
          velU[IX(i, j)] -= 0.5 * N * (p[IX(i + 1, j)] - p[IX(i - 1, j)]);
          velV[IX(i, j)] -= 0.5 * N * (p[IX(i, j + 1)] - p[IX(i, j - 1)]);
        }
      }
      setBnd(1, velU);
      setBnd(2, velV);
    }

    function step(dt = 0.05) {
      diffuse(1, uPrev, u, visc, dt);
      diffuse(2, vPrev, v, visc, dt);
      project(uPrev, vPrev, u, v);
      advect(1, u, uPrev, uPrev, vPrev, dt);
      advect(2, v, vPrev, uPrev, vPrev, dt);
      project(u, v, uPrev, vPrev);
      diffuse(0, densPrev, dens, diff, dt);
      advect(0, dens, densPrev, u, v, dt);
    }

    function addSource(x, y, amount, vx = 0, vy = 0) {
      dens[IX(x, y)] += amount;
      u[IX(x, y)] += vx;
      v[IX(x, y)] += vy;
    }

    return { N, dens, u, v, IX, addSource, step };
  }

  function mountStableFluidsLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `<div class="sf-lab"><h2>Jos Stam Stable-Fluids Smoke Lab</h2><canvas class="sf-canvas" width="256" height="256"></canvas></div>`;
    const canvas = container.querySelector('.sf-canvas');
    const ctx = canvas.getContext('2d');
    const solver = createFluidSolver(32);
    solver.addSource(16, 26, 40, 0, -3.5);
    for (let i = 0; i < 8; i++) solver.step(0.05);
    const cell = canvas.width / solver.N;
    for (let j = 1; j <= solver.N; j++) {
      for (let i = 1; i <= solver.N; i++) {
        const d = Math.min(255, Math.round(solver.dens[solver.IX(i, j)] * 40));
        ctx.fillStyle = `rgb(${d}, ${d}, ${Math.min(255, d + 20)})`;
        ctx.fillRect((i - 1) * cell, (j - 1) * cell, cell, cell);
      }
    }
    return { solver };
  }

  return { createFluidSolver, mountStableFluidsLab };
}));

/* ============================================================================
 * ArcadeVerse — Eulerian Grid Smoke & Ink Advection Fluid Solver (Stable Fluids)
 * Pure Vanilla JS/2D Canvas, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.StableFluids2D = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  class FluidGrid {
    constructor(size = 64, diffusion = 0.0001, viscosity = 0.0001) {
      this.N = size;
      this.diffusion = diffusion;
      this.viscosity = viscosity;
      const len = (size + 2) * (size + 2);
      this.s = new Float32Array(len);
      this.density = new Float32Array(len);
      this.vx = new Float32Array(len);
      this.vy = new Float32Array(len);
      this.vx0 = new Float32Array(len);
      this.vy0 = new Float32Array(len);
      this.p = new Float32Array(len);
      this.div = new Float32Array(len);
    }

    idx(x, y) {
      const N = this.N;
      const cx = Math.max(0, Math.min(N + 1, x));
      const cy = Math.max(0, Math.min(N + 1, y));
      return cx + (N + 2) * cy;
    }

    addDensity(x, y, amount) {
      this.density[this.idx(x, y)] += amount;
    }

    addVelocity(x, y, amountX, amountY) {
      const i = this.idx(x, y);
      this.vx[i] += amountX;
      this.vy[i] += amountY;
    }

    setBnd(b, x) {
      const N = this.N;
      for (let i = 1; i <= N; i++) {
        x[this.idx(0, i)] = b === 1 ? -x[this.idx(1, i)] : x[this.idx(1, i)];
        x[this.idx(N + 1, i)] = b === 1 ? -x[this.idx(N, i)] : x[this.idx(N, i)];
        x[this.idx(i, 0)] = b === 2 ? -x[this.idx(i, 1)] : x[this.idx(i, 1)];
        x[this.idx(i, N + 1)] = b === 2 ? -x[this.idx(i, N)] : x[this.idx(i, N)];
      }
      x[this.idx(0, 0)] = 0.5 * (x[this.idx(1, 0)] + x[this.idx(0, 1)]);
      x[this.idx(0, N + 1)] = 0.5 * (x[this.idx(1, N + 1)] + x[this.idx(0, N)]);
      x[this.idx(N + 1, 0)] = 0.5 * (x[this.idx(N, 0)] + x[this.idx(N + 1, 1)]);
      x[this.idx(N + 1, N + 1)] = 0.5 * (x[this.idx(N, N + 1)] + x[this.idx(N + 1, N)]);
    }

    linSolve(b, x, x0, a, c, iter = 12) {
      const N = this.N;
      const cRecip = 1 / c;
      for (let k = 0; k < iter; k++) {
        for (let j = 1; j <= N; j++) {
          for (let i = 1; i <= N; i++) {
            x[this.idx(i, j)] =
              (x0[this.idx(i, j)] +
                a * (x[this.idx(i + 1, j)] + x[this.idx(i - 1, j)] + x[this.idx(i, j + 1)] + x[this.idx(i, j - 1)])) *
              cRecip;
          }
        }
        this.setBnd(b, x);
      }
    }

    diffuse(b, x, x0, diff, dt) {
      const a = dt * diff * this.N * this.N;
      this.linSolve(b, x, x0, a, 1 + 4 * a);
    }

    advect(b, d, d0, vx, vy, dt) {
      const N = this.N;
      const dtx = dt * N;
      const dty = dt * N;
      for (let j = 1; j <= N; j++) {
        for (let i = 1; i <= N; i++) {
          let x = i - dtx * vx[this.idx(i, j)];
          let y = j - dty * vy[this.idx(i, j)];
          x = Math.max(0.5, Math.min(N + 0.5, x));
          y = Math.max(0.5, Math.min(N + 0.5, y));
          const i0 = Math.floor(x);
          const i1 = i0 + 1;
          const j0 = Math.floor(y);
          const j1 = j0 + 1;
          const s1 = x - i0;
          const s0 = 1 - s1;
          const t1 = y - j0;
          const t0 = 1 - t1;
          d[this.idx(i, j)] =
            s0 * (t0 * d0[this.idx(i0, j0)] + t1 * d0[this.idx(i0, j1)]) +
            s1 * (t0 * d0[this.idx(i1, j0)] + t1 * d0[this.idx(i1, j1)]);
        }
      }
      this.setBnd(b, d);
    }

    project(vx, vy, p, div) {
      const N = this.N;
      for (let j = 1; j <= N; j++) {
        for (let i = 1; i <= N; i++) {
          div[this.idx(i, j)] =
            (-0.5 *
              (vx[this.idx(i + 1, j)] - vx[this.idx(i - 1, j)] + vy[this.idx(i, j + 1)] - vy[this.idx(i, j - 1)])) /
            N;
          p[this.idx(i, j)] = 0;
        }
      }
      this.setBnd(0, div);
      this.setBnd(0, p);
      this.linSolve(0, p, div, 1, 4);

      for (let j = 1; j <= N; j++) {
        for (let i = 1; i <= N; i++) {
          vx[this.idx(i, j)] -= 0.5 * (p[this.idx(i + 1, j)] - p[this.idx(i - 1, j)]) * N;
          vy[this.idx(i, j)] -= 0.5 * (p[this.idx(i, j + 1)] - p[this.idx(i, j - 1)]) * N;
        }
      }
      this.setBnd(1, vx);
      this.setBnd(2, vy);
    }

    step(dt = 0.016) {
      this.diffuse(1, this.vx0, this.vx, this.viscosity, dt);
      this.diffuse(2, this.vy0, this.vy, this.viscosity, dt);
      this.project(this.vx0, this.vy0, this.p, this.div);
      this.advect(1, this.vx, this.vx0, this.vx0, this.vy0, dt);
      this.advect(2, this.vy, this.vy0, this.vx0, this.vy0, dt);
      this.project(this.vx, this.vy, this.p, this.div);

      this.diffuse(0, this.s, this.density, this.diffusion, dt);
      this.advect(0, this.density, this.s, this.vx, this.vy, dt);
    }

    totalDivergence() {
      let sum = 0;
      const N = this.N;
      for (let j = 1; j <= N; j++) {
        for (let i = 1; i <= N; i++) {
          sum += Math.abs(
            this.vx[this.idx(i + 1, j)] -
              this.vx[this.idx(i - 1, j)] +
              this.vy[this.idx(i, j + 1)] -
              this.vy[this.idx(i, j - 1)]
          );
        }
      }
      return sum;
    }
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('StableFluids2D: container not found');

    const N = options.size || 64;
    const fluid = new FluidGrid(N);
    el.classList.add('av-fluid-lab');
    el.innerHTML = `
      <div class="av-fluid-toolbar">
        <button type="button" data-action="clear" class="av-fluid-btn">Clear Ink</button>
        <span class="av-fluid-status">Drag on canvas to inject ink and velocity.</span>
      </div>
      <canvas class="av-fluid-canvas" width="512" height="512"></canvas>
    `;

    const canvas = el.querySelector('.av-fluid-canvas');
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(N, N);
    const offscreen = document.createElement('canvas');
    offscreen.width = N;
    offscreen.height = N;
    const octx = offscreen.getContext('2d');

    let dragging = false;
    let lastPos = null;
    let rafId = 0;

    el.querySelector('[data-action="clear"]').addEventListener('click', () => {
      fluid.density.fill(0);
      fluid.vx.fill(0);
      fluid.vy.fill(0);
    });

    const getGridPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.floor(((e.clientX - rect.left) / rect.width) * N) + 1,
        y: Math.floor(((e.clientY - rect.top) / rect.height) * N) + 1
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastPos = getGridPos(e);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const pos = getGridPos(e);
      fluid.addDensity(pos.x, pos.y, 120);
      if (lastPos) {
        fluid.addVelocity(pos.x, pos.y, (pos.x - lastPos.x) * 4, (pos.y - lastPos.y) * 4);
      }
      lastPos = pos;
    });

    window.addEventListener('pointerup', () => {
      dragging = false;
      lastPos = null;
    });

    function tick() {
      fluid.step(0.016);
      for (let j = 1; j <= N; j++) {
        for (let i = 1; i <= N; i++) {
          const d = Math.min(255, Math.floor(fluid.density[fluid.idx(i, j)] * 2.5));
          const p = ((j - 1) * N + (i - 1)) * 4;
          img.data[p] = Math.min(255, d * 0.35);
          img.data[p + 1] = Math.min(255, d * 0.85);
          img.data[p + 2] = d;
          img.data[p + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
      rafId = requestAnimationFrame(tick);
    }

    tick();
    return { fluid, destroy() { cancelAnimationFrame(rafId); } };
  }

  return { FluidGrid, mount };
});

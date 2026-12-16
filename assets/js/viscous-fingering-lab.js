/* ============================================================================
 * ArcadeVerse — Hele-Shaw Viscous Fingering (Saffman-Taylor Instability) Lab
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ViscousFingeringLab = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class HeleShawGrid {
    constructor(size = 48, seed = 42) {
      this.N = size;
      this.rng = mulberry32(seed);
      this.solid = new Uint8Array(size * size);
      this.pressure = new Float64Array(size * size);
      const mid = Math.floor(size / 2);
      this.solid[mid * size + mid] = 1;
      this.pressure[mid * size + mid] = 1.0;
    }

    idx(x, y) {
      return y * this.N + x;
    }

    relaxPressureSOR(omega = 1.65, iterations = 30) {
      const N = this.N;
      let maxResidual = 0;
      for (let it = 0; it < iterations; it++) {
        maxResidual = 0;
        for (let y = 1; y < N - 1; y++) {
          for (let x = 1; x < N - 1; x++) {
            const i = this.idx(x, y);
            if (this.solid[i]) {
              this.pressure[i] = 1.0;
              continue;
            }
            const avg = 0.25 * (
              this.pressure[this.idx(x + 1, y)] +
              this.pressure[this.idx(x - 1, y)] +
              this.pressure[this.idx(x, y + 1)] +
              this.pressure[this.idx(x, y - 1)]
            );
            const res = avg - this.pressure[i];
            this.pressure[i] += omega * res;
            maxResidual = Math.max(maxResidual, Math.abs(res));
          }
        }
      }
      return maxResidual;
    }

    growStep(eta = 1.5) {
      const N = this.N;
      const candidates = [];
      let sumWeight = 0;

      for (let y = 1; y < N - 1; y++) {
        for (let x = 1; x < N - 1; x++) {
          const i = this.idx(x, y);
          if (this.solid[i]) continue;
          const hasNeighbor =
            this.solid[this.idx(x + 1, y)] ||
            this.solid[this.idx(x - 1, y)] ||
            this.solid[this.idx(x, y + 1)] ||
            this.solid[this.idx(x, y - 1)];
          if (!hasNeighbor) continue;

          const grad = Math.max(1e-6, 1.0 - this.pressure[i]);
          const w = Math.pow(grad, eta);
          candidates.push({ i, w });
          sumWeight += w;
        }
      }

      if (candidates.length === 0) return false;
      let r = this.rng() * sumWeight;
      for (const c of candidates) {
        r -= c.w;
        if (r <= 0) {
          this.solid[c.i] = 1;
          this.pressure[c.i] = 1.0;
          return true;
        }
      }
      const last = candidates[candidates.length - 1];
      this.solid[last.i] = 1;
      return true;
    }

    countActive() {
      let c = 0;
      for (let i = 0; i < this.solid.length; i++) if (this.solid[i]) c++;
      return c;
    }
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ViscousFingeringLab: container not found');

    const N = options.size || 64;
    let grid = new HeleShawGrid(N, 42);
    let eta = 1.6;
    let rafId = 0;

    el.classList.add('av-hele-shaw-lab');
    el.innerHTML = `
      <div class="av-hele-toolbar">
        <label class="av-hele-label">Viscosity Contrast eta:
          <input type="range" min="0.2" max="3.0" step="0.2" value="1.6" data-param="eta" />
        </label>
        <button type="button" data-action="reset" class="av-hele-btn">Reset Injection</button>
        <span class="av-hele-status">Active Cells: 1</span>
      </div>
      <canvas class="av-hele-canvas" width="512" height="512"></canvas>
    `;

    const canvas = el.querySelector('.av-hele-canvas');
    const ctx = canvas.getContext('2d');
    const statusEl = el.querySelector('.av-hele-status');
    const etaInput = el.querySelector('[data-param="eta"]');

    etaInput.addEventListener('input', () => {
      eta = parseFloat(etaInput.value);
    });

    el.querySelector('[data-action="reset"]').addEventListener('click', () => {
      grid = new HeleShawGrid(N, 42);
    });

    function tick() {
      grid.relaxPressureSOR(1.6, 12);
      for (let k = 0; k < 3; k++) grid.growStep(eta);
      statusEl.textContent = `Active Cells: ${grid.countActive()} | eta: ${eta.toFixed(1)}`;

      const cellW = canvas.width / N;
      const cellH = canvas.height / N;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const i = grid.idx(x, y);
          if (grid.solid[i]) {
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(x * cellW, y * cellH, cellW + 0.5, cellH + 0.5);
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    }

    tick();
    return { grid, destroy() { cancelAnimationFrame(rafId); } };
  }

  return { HeleShawGrid, mount };
});

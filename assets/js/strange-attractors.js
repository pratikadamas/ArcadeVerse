/**
 * Procedural 2D Lorenz, Clifford and De Jong Strange Attractor Chaos Engine
 * Computes deterministic chaos trajectories with logarithmic density tone mapping,
 * RK4 integration for 3D Lorenz projection, and bounded divergence guards.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.StrangeAttractors = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  // Preset canonical parameters
  const PRESETS = {
    clifford1: { type: 'clifford', a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
    clifford2: { type: 'clifford', a: 1.7, b: 1.7, c: 0.6, d: 1.2 },
    dejong1: { type: 'dejong', a: 1.4, b: -2.3, c: 2.4, d: -2.1 },
    dejong2: { type: 'dejong', a: 2.01, b: -2.53, c: 1.61, d: -0.33 },
    lorenz: { type: 'lorenz', sigma: 10, rho: 28, beta: 8 / 3, dt: 0.008 }
  };

  /**
   * Evaluates one step of Clifford attractor:
   * x_{n+1} = sin(a * y_n) + c * cos(a * x_n)
   * y_{n+1} = sin(b * x_n) + d * cos(b * y_n)
   */
  function stepClifford(x, y, a, b, c, d) {
    const nextX = Math.sin(a * y) + c * Math.cos(a * x);
    const nextY = Math.sin(b * x) + d * Math.cos(b * y);
    return { x: nextX, y: nextY };
  }

  /**
   * Evaluates one step of De Jong attractor:
   * x_{n+1} = sin(a * y_n) - cos(b * x_n)
   * y_{n+1} = sin(c * x_n) - cos(d * y_n)
   */
  function stepDeJong(x, y, a, b, c, d) {
    const nextX = Math.sin(a * y) - Math.cos(b * x);
    const nextY = Math.sin(c * x) - Math.cos(d * y);
    return { x: nextX, y: nextY };
  }

  /**
   * Evaluates Lorenz equations derivative:
   * dx/dt = sigma * (y - x)
   * dy/dt = x * (rho - z) - y
   * dz/dt = x * y - beta * z
   */
  function lorenzDeriv(x, y, z, sigma, rho, beta) {
    return {
      dx: sigma * (y - x),
      dy: x * (rho - z) - y,
      dz: x * y - beta * z
    };
  }

  /**
   * RK4 integration step for Lorenz attractor
   */
  function stepLorenzRK4(x, y, z, sigma, rho, beta, dt) {
    const k1 = lorenzDeriv(x, y, z, sigma, rho, beta);

    const k2 = lorenzDeriv(
      x + 0.5 * dt * k1.dx,
      y + 0.5 * dt * k1.dy,
      z + 0.5 * dt * k1.dz,
      sigma, rho, beta
    );

    const k3 = lorenzDeriv(
      x + 0.5 * dt * k2.dx,
      y + 0.5 * dt * k2.dy,
      z + 0.5 * dt * k2.dz,
      sigma, rho, beta
    );

    const k4 = lorenzDeriv(
      x + dt * k3.dx,
      y + dt * k3.dy,
      z + dt * k3.dz,
      sigma, rho, beta
    );

    return {
      x: x + (dt / 6.0) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx),
      y: y + (dt / 6.0) * (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy),
      z: z + (dt / 6.0) * (k1.dz + 2 * k2.dz + 2 * k3.dz + k4.dz)
    };
  }

  class AttractorPlotter {
    constructor(width = 300, height = 300, options = {}) {
      this.width = width;
      this.height = height;
      this.density = new Float32Array(width * height);
      this.maxDensity = 0;
      this.type = options.type || 'clifford';
      this.params = Object.assign({}, PRESETS.clifford1, options.params);
      this.currentX = 0.1;
      this.currentY = 0.1;
      this.currentZ = 25.0;
      this.palette = options.palette || 'plasma';
      this.rotationAngle = 0;
    }

    reset() {
      this.density.fill(0);
      this.maxDensity = 0;
      this.currentX = 0.1;
      this.currentY = 0.1;
      this.currentZ = 25.0;
    }

    /**
     * Samples N points onto density histogram with divergence checks
     */
    sampleBatch(batchCount = 20000) {
      const w = this.width;
      const h = this.height;

      let x = this.currentX;
      let y = this.currentY;
      let z = this.currentZ;

      if (this.type === 'clifford') {
        const { a, b, c, d } = this.params;
        const scale = w * 0.22;
        const cx = w * 0.5;
        const cy = h * 0.5;

        for (let i = 0; i < batchCount; i++) {
          const next = stepClifford(x, y, a, b, c, d);
          x = next.x;
          y = next.y;

          if (!Number.isFinite(x) || !Number.isFinite(y)) {
            x = 0.1;
            y = 0.1;
            break;
          }

          const px = Math.floor(cx + x * scale);
          const py = Math.floor(cy + y * scale);

          if (px >= 0 && px < w && py >= 0 && py < h) {
            const idx = py * w + px;
            this.density[idx] += 1;
            if (this.density[idx] > this.maxDensity) {
              this.maxDensity = this.density[idx];
            }
          }
        }
      } else if (this.type === 'dejong') {
        const { a, b, c, d } = this.params;
        const scale = w * 0.22;
        const cx = w * 0.5;
        const cy = h * 0.5;

        for (let i = 0; i < batchCount; i++) {
          const next = stepDeJong(x, y, a, b, c, d);
          x = next.x;
          y = next.y;

          if (!Number.isFinite(x) || !Number.isFinite(y)) {
            x = 0.1;
            y = 0.1;
            break;
          }

          const px = Math.floor(cx + x * scale);
          const py = Math.floor(cy + y * scale);

          if (px >= 0 && px < w && py >= 0 && py < h) {
            const idx = py * w + px;
            this.density[idx] += 1;
            if (this.density[idx] > this.maxDensity) {
              this.maxDensity = this.density[idx];
            }
          }
        }
      } else if (this.type === 'lorenz') {
        const { sigma, rho, beta, dt } = this.params;
        const scale = w * 0.016;
        const cx = w * 0.5;
        const cy = h * 0.5;
        const cosA = Math.cos(this.rotationAngle);
        const sinA = Math.sin(this.rotationAngle);

        for (let i = 0; i < batchCount; i++) {
          const next = stepLorenzRK4(x, y, z, sigma, rho, beta, dt);
          x = next.x;
          y = next.y;
          z = next.z;

          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
            x = 0.1;
            y = 0.1;
            z = 25.0;
            break;
          }

          // 3D rotation projection around Y axis
          const rotX = x * cosA - (z - 28) * sinA;
          const rotZ = x * sinA + (z - 28) * cosA;

          const px = Math.floor(cx + rotX * scale);
          const py = Math.floor(cy + y * scale);

          if (px >= 0 && px < w && py >= 0 && py < h) {
            const idx = py * w + px;
            this.density[idx] += 1;
            if (this.density[idx] > this.maxDensity) {
              this.maxDensity = this.density[idx];
            }
          }
        }
      }

      this.currentX = x;
      this.currentY = y;
      this.currentZ = z;
    }

    /**
     * Renders density buffer into ImageData using logarithmic tone mapping
     */
    renderToImageData(imgData) {
      const data = imgData.data;
      const totalPixels = this.width * this.height;
      const logMax = Math.log(1 + this.maxDensity);

      if (logMax === 0) {
        data.fill(0);
        return;
      }

      for (let i = 0; i < totalPixels; i++) {
        const d = this.density[i];
        const pIdx = i * 4;

        if (d > 0) {
          const norm = Math.log(1 + d) / logMax;

          if (this.palette === 'plasma') {
            data[pIdx] = Math.floor(norm * 240);
            data[pIdx + 1] = Math.floor(Math.sin(norm * Math.PI) * 180);
            data[pIdx + 2] = Math.floor((1 - norm) * 255);
          } else if (this.palette === 'bioluminescent') {
            data[pIdx] = Math.floor(norm * 40);
            data[pIdx + 1] = Math.floor(norm * 242);
            data[pIdx + 2] = Math.floor(norm * 254);
          } else {
            // Solar flare
            data[pIdx] = Math.floor(norm * 255);
            data[pIdx + 1] = Math.floor(norm * norm * 200);
            data[pIdx + 2] = Math.floor(norm * 30);
          }
          data[pIdx + 3] = 255;
        } else {
          data[pIdx] = 0;
          data[pIdx + 1] = 0;
          data[pIdx + 2] = 0;
          data[pIdx + 3] = 255;
        }
      }
    }
  }

  function createStudio(container, options = {}) {
    if (!container) return null;

    const plotter = new AttractorPlotter(300, 300, options);

    container.innerHTML = `
      <div class="attractor-container">
        <div class="attractor-header">
          <h2 class="attractor-title">Strange Attractor Chaos Visualizer</h2>
          <span style="font-size:0.85rem;color:var(--attractor-muted);">Deterministic Chaos Manifolds</span>
        </div>
        <div class="attractor-workspace">
          <div class="attractor-canvas-wrapper">
            <canvas class="attractor-canvas" width="300" height="300"></canvas>
          </div>
          <div class="attractor-controls-panel">
            <div class="attractor-control-group">
              <label class="attractor-control-label">Attractor Model</label>
              <select class="attractor-select" id="attractor-model-select">
                <option value="clifford1" selected>Clifford Attractor A</option>
                <option value="clifford2">Clifford Attractor B</option>
                <option value="dejong1">Peter de Jong A</option>
                <option value="dejong2">Peter de Jong B</option>
                <option value="lorenz">Lorenz 3D Projected</option>
              </select>
            </div>
            <div class="attractor-control-group">
              <label class="attractor-control-label">Color Palette</label>
              <select class="attractor-select" id="attractor-palette-select">
                <option value="plasma" selected>Plasma Nebula</option>
                <option value="bioluminescent">Bioluminescent Cyan</option>
                <option value="solar">Solar Flare</option>
              </select>
            </div>
            <div class="attractor-btn-row">
              <button class="attractor-btn" id="attractor-btn-random">Randomize</button>
              <button class="attractor-btn attractor-btn-secondary" id="attractor-btn-clear">Clear</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('.attractor-canvas');
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(300, 300);

    const selectModel = container.querySelector('#attractor-model-select');
    const selectPalette = container.querySelector('#attractor-palette-select');
    const btnRandom = container.querySelector('#attractor-btn-random');
    const btnClear = container.querySelector('#attractor-btn-clear');

    let animId = null;

    selectModel.addEventListener('change', (e) => {
      const preset = PRESETS[e.target.value];
      plotter.type = preset.type;
      plotter.params = Object.assign({}, preset);
      plotter.reset();
    });

    selectPalette.addEventListener('change', (e) => {
      plotter.palette = e.target.value;
    });

    btnRandom.addEventListener('click', () => {
      if (plotter.type === 'clifford' || plotter.type === 'dejong') {
        plotter.params.a = (Math.random() * 4 - 2).toFixed(2) * 1;
        plotter.params.b = (Math.random() * 4 - 2).toFixed(2) * 1;
        plotter.params.c = (Math.random() * 4 - 2).toFixed(2) * 1;
        plotter.params.d = (Math.random() * 4 - 2).toFixed(2) * 1;
      }
      plotter.reset();
    });

    btnClear.addEventListener('click', () => plotter.reset());

    function loop() {
      if (plotter.type === 'lorenz') {
        plotter.rotationAngle += 0.015;
      }
      plotter.sampleBatch(25000);
      plotter.renderToImageData(imgData);
      ctx.putImageData(imgData, 0, 0);
      animId = requestAnimationFrame(loop);
    }

    animId = requestAnimationFrame(loop);

    return {
      plotter,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
      }
    };
  }

  return {
    PRESETS,
    stepClifford,
    stepDeJong,
    stepLorenzRK4,
    AttractorPlotter,
    createStudio
  };
}));

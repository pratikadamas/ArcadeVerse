/**
 * Reaction-Diffusion Gray-Scott Morphogenesis Pattern Simulator Engine
 * Pure Vanilla JS, HTML5 Canvas, 9-point Laplacian PDE solver. Zero external libs. Zero emojis.
 */

// Morphogenesis presets for feed (F) and kill (K) rates
const GRAY_SCOTT_PRESETS = {
  mitosis:   { name: 'Mitosis Cells', f: 0.0367, k: 0.0649 },
  coral:     { name: 'Coral Growth',  f: 0.0545, k: 0.0620 },
  spirals:   { name: 'Spirals',       f: 0.0180, k: 0.0510 },
  solitons:  { name: 'Soliton Spots', f: 0.0300, k: 0.0620 },
  worms:     { name: 'Worms & Mazes', f: 0.0780, k: 0.0610 }
};

// 9-point isotropic discrete Laplacian kernel:
// [ 0.05, 0.20, 0.05 ]
// [ 0.20, -1.0, 0.20 ]
// [ 0.05, 0.20, 0.05 ]
// Total weights sum exactly to 0.0 on uniform fields
const LAPLACIAN_WEIGHTS = {
  center: -1.0,
  adjacent: 0.20,
  diagonal: 0.05
};

class GrayScottSimulation {
  constructor(width = 160, height = 120) {
    this.w = width;
    this.h = height;
    this.size = width * height;

    // Concentrations of chemicals U and V
    this.u = new Float32Array(this.size);
    this.v = new Float32Array(this.size);
    this.nextU = new Float32Array(this.size);
    this.nextV = new Float32Array(this.size);

    // Diffusion constants
    this.Du = 0.2097; // U diffusion rate
    this.Dv = 0.105;  // V diffusion rate

    // Reaction parameters
    this.f = 0.0545; // Feed rate
    this.k = 0.0620; // Kill rate
    this.dt = 1.0;

    this.reset();
  }

  reset() {
    // Fill entire space with U = 1, V = 0
    this.u.fill(1.0);
    this.v.fill(0.0);
    this.seedCenter(12);
  }

  // Seed a square patch of V in the center
  seedCenter(radius = 10) {
    const cx = Math.floor(this.w / 2);
    const cy = Math.floor(this.h / 2);
    this.seedBrush(cx, cy, radius);
  }

  seedBrush(cx, cy, radius = 6) {
    for (let dy = -radius; dy <= radius; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= this.h) continue;
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx;
        if (x < 0 || x >= this.w) continue;
        if (dx * dx + dy * dy <= radius * radius) {
          const idx = y * this.w + x;
          this.v[idx] = 0.9 + Math.random() * 0.1;
          this.u[idx] = 0.5;
        }
      }
    }
  }

  // 9-point Laplacian with toroidal periodic boundary conditions
  laplacian(grid, x, y) {
    const w = this.w;
    const h = this.h;

    const left = (x - 1 + w) % w;
    const right = (x + 1) % w;
    const top = ((y - 1 + h) % h) * w;
    const bottom = ((y + 1) % h) * w;
    const centerY = y * w;

    const c = grid[centerY + x];
    const adj = grid[centerY + left] + grid[centerY + right] + grid[top + x] + grid[bottom + x];
    const diag = grid[top + left] + grid[top + right] + grid[bottom + left] + grid[bottom + right];

    return (
      c * LAPLACIAN_WEIGHTS.center +
      adj * LAPLACIAN_WEIGHTS.adjacent +
      diag * LAPLACIAN_WEIGHTS.diagonal
    );
  }

  // Advance simulation by one PDE timestep:
  // dU/dt = Du * del^2(U) - U * V^2 + F * (1 - U)
  // dV/dt = Dv * del^2(V) + U * V^2 - (F + K) * V
  step() {
    const w = this.w;
    const h = this.h;
    const f = this.f;
    const k = this.k;
    const Du = this.Du;
    const Dv = this.Dv;
    const dt = this.dt;

    for (let y = 0; y < h; y++) {
      const yOffset = y * w;
      for (let x = 0; x < w; x++) {
        const idx = yOffset + x;
        const uVal = this.u[idx];
        const vVal = this.v[idx];

        const lapU = this.laplacian(this.u, x, y);
        const lapV = this.laplacian(this.v, x, y);

        const uvv = uVal * vVal * vVal;

        const du = Du * lapU - uvv + f * (1.0 - uVal);
        const dv = Dv * lapV + uvv - (f + k) * vVal;

        // Clamping between [0, 1] ensures numerical stability
        this.nextU[idx] = Math.max(0.0, Math.min(1.0, uVal + du * dt));
        this.nextV[idx] = Math.max(0.0, Math.min(1.0, vVal + dv * dt));
      }
    }

    // Swap buffers
    const tempU = this.u;
    this.u = this.nextU;
    this.nextU = tempU;

    const tempV = this.v;
    this.v = this.nextV;
    this.nextV = tempV;
  }
}

class GrayScottStudio {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.sim = new GrayScottSimulation(160, 120);
    this.isRunning = true;
    this.stepsPerFrame = 8;
    this.brushRadius = 5;
    this.isBrushing = false;

    if (this.container) {
      this.initUI();
    }
  }

  initUI() {
    this.container.innerHTML = `
      <div class="grayscott-studio-wrapper">
        <header class="grayscott-header">
          <h2>Reaction-Diffusion Gray-Scott Morphogenesis Simulator</h2>
          <div class="grayscott-transport">
            <button id="gs-pause-btn" class="gs-btn">Pause</button>
            <button id="gs-clear-btn" class="gs-btn">Reset</button>
            <button id="gs-export-btn" class="gs-btn">Export PNG</button>
          </div>
        </header>

        <div class="grayscott-presets">
          ${Object.entries(GRAY_SCOTT_PRESETS).map(([key, p]) => `
            <button class="gs-preset-btn ${key === 'coral' ? 'active' : ''}" data-preset="${key}">
              ${p.name}
            </button>
          `).join('')}
        </div>

        <div class="grayscott-main-grid">
          <!-- Simulation Viewport -->
          <div class="grayscott-canvas-card">
            <canvas id="grayscott-canvas" width="480" height="360"></canvas>
            <div class="gs-hint">Click & drag on canvas to seed chemical V</div>
          </div>

          <!-- (f, k) Parameter Controls -->
          <div class="grayscott-params-card">
            <div class="param-row">
              <label>Feed Rate (F): <span id="val-f">${this.sim.f.toFixed(4)}</span></label>
              <input type="range" id="slider-f" min="0.0100" max="0.0900" step="0.0005" value="${this.sim.f}">
            </div>
            <div class="param-row">
              <label>Kill Rate (K): <span id="val-k">${this.sim.k.toFixed(4)}</span></label>
              <input type="range" id="slider-k" min="0.0450" max="0.0700" step="0.0005" value="${this.sim.k}">
            </div>
            <div class="param-row">
              <label>Steps/Frame: <span id="val-speed">${this.stepsPerFrame}</span></label>
              <input type="range" id="slider-speed" min="1" max="16" step="1" value="${this.stepsPerFrame}">
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindEvents();
    this.startLoop();
  }

  bindEvents() {
    const pauseBtn = this.container.querySelector('#gs-pause-btn');
    pauseBtn.addEventListener('click', () => {
      this.isRunning = !this.isRunning;
      pauseBtn.textContent = this.isRunning ? 'Pause' : 'Resume';
    });

    const clearBtn = this.container.querySelector('#gs-clear-btn');
    clearBtn.addEventListener('click', () => {
      this.sim.reset();
    });

    const exportBtn = this.container.querySelector('#gs-export-btn');
    exportBtn.addEventListener('click', () => {
      const canvas = this.container.querySelector('#grayscott-canvas');
      const a = document.createElement('a');
      a.download = `grayscott-${Date.now()}.png`;
      a.href = canvas.toDataURL();
      a.click();
    });

    // Preset buttons
    const presetBtns = this.container.querySelectorAll('.gs-preset-btn');
    presetBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        presetBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const p = GRAY_SCOTT_PRESETS[btn.dataset.preset];
        if (p) {
          this.sim.f = p.f;
          this.sim.k = p.k;
          this.container.querySelector('#slider-f').value = p.f;
          this.container.querySelector('#slider-k').value = p.k;
          this.container.querySelector('#val-f').textContent = p.f.toFixed(4);
          this.container.querySelector('#val-k').textContent = p.k.toFixed(4);
          this.sim.reset();
        }
      });
    });

    // Sliders
    const fSlider = this.container.querySelector('#slider-f');
    const fVal = this.container.querySelector('#val-f');
    fSlider.addEventListener('input', (e) => {
      this.sim.f = parseFloat(e.target.value);
      fVal.textContent = this.sim.f.toFixed(4);
    });

    const kSlider = this.container.querySelector('#slider-k');
    const kVal = this.container.querySelector('#val-k');
    kSlider.addEventListener('input', (e) => {
      this.sim.k = parseFloat(e.target.value);
      kVal.textContent = this.sim.k.toFixed(4);
    });

    const speedSlider = this.container.querySelector('#slider-speed');
    const speedVal = this.container.querySelector('#val-speed');
    speedSlider.addEventListener('input', (e) => {
      this.stepsPerFrame = parseInt(e.target.value, 10);
      speedVal.textContent = this.stepsPerFrame;
    });

    // Canvas brush seeding
    const canvas = this.container.querySelector('#grayscott-canvas');
    const handleBrush = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = this.sim.w / rect.width;
      const scaleY = this.sim.h / rect.height;
      const x = Math.floor((e.clientX - rect.left) * scaleX);
      const y = Math.floor((e.clientY - rect.top) * scaleY);
      this.sim.seedBrush(x, y, this.brushRadius);
    };

    canvas.addEventListener('mousedown', (e) => {
      this.isBrushing = true;
      handleBrush(e);
    });
    window.addEventListener('mousemove', (e) => {
      if (this.isBrushing) handleBrush(e);
    });
    window.addEventListener('mouseup', () => {
      this.isBrushing = false;
    });
  }

  startLoop() {
    const canvas = this.container.querySelector('#grayscott-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Off-screen canvas for pixel manipulation
    const offscreen = document.createElement('canvas');
    offscreen.width = this.sim.w;
    offscreen.height = this.sim.h;
    const offCtx = offscreen.getContext('2d');
    const imgData = offCtx.createImageData(this.sim.w, this.sim.h);
    const pixels = imgData.data;

    const render = () => {
      requestAnimationFrame(render);
      if (this.isRunning) {
        for (let s = 0; s < this.stepsPerFrame; s++) {
          this.sim.step();
        }
      }

      // Map (U, V) concentration into vivid bioluminescent color ramp
      const v = this.sim.v;
      const u = this.sim.u;
      const len = this.sim.size;

      for (let i = 0; i < len; i++) {
        const valV = v[i];
        const valU = u[i];
        const pIdx = i * 4;

        // Deep blue to electric cyan to magenta/yellow
        pixels[pIdx + 0] = Math.min(255, Math.floor(valV * 320 * (1.0 - valU)));
        pixels[pIdx + 1] = Math.min(255, Math.floor(valV * 240 + valU * 30));
        pixels[pIdx + 2] = Math.min(255, Math.floor(valU * 160 + valV * 255));
        pixels[pIdx + 3] = 255;
      }

      offCtx.putImageData(imgData, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
    };
    render();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    GRAY_SCOTT_PRESETS,
    LAPLACIAN_WEIGHTS,
    GrayScottSimulation,
    GrayScottStudio
  };
}

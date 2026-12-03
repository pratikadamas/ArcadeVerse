/**
 * Floyd-Steinberg & Bayer Ordered-Dithering Retro Palette Quantizer Engine
 * Pure Vanilla JS, Canvas ImageData. Zero external dependencies. Zero emojis.
 */

// Recursive Bayer Matrix Generation: M_2n = [[4*M_n, 4*M_n + 2], [4*M_n + 3, 4*M_n + 1]]
function generateBayerMatrix(n) {
  if (n === 2) {
    return [
      [0, 2],
      [3, 1]
    ];
  }
  const half = generateBayerMatrix(n / 2);
  const matrix = Array.from({ length: n }, () => new Array(n));
  const halfN = n / 2;

  for (let y = 0; y < halfN; y++) {
    for (let x = 0; x < halfN; x++) {
      const val = half[y][x];
      matrix[y][x] = 4 * val;
      matrix[y][x + halfN] = 4 * val + 2;
      matrix[y + halfN][x] = 4 * val + 3;
      matrix[y + halfN][x + halfN] = 4 * val + 1;
    }
  }
  return matrix;
}

// Error Diffusion Kernels
// Weights array: [{ dx, dy, weight }] where sum(weight) = divisor
const ERROR_KERNELS = {
  floydSteinberg: {
    divisor: 16,
    weights: [
      { dx: 1, dy: 0, weight: 7 },
      { dx: -1, dy: 1, weight: 3 },
      { dx: 0, dy: 1, weight: 5 },
      { dx: 1, dy: 1, weight: 1 }
    ]
  },
  atkinson: {
    divisor: 8,
    weights: [
      { dx: 1, dy: 0, weight: 1 },
      { dx: 2, dy: 0, weight: 1 },
      { dx: -1, dy: 1, weight: 1 },
      { dx: 0, dy: 1, weight: 1 },
      { dx: 1, dy: 1, weight: 1 },
      { dx: 0, dy: 2, weight: 1 }
    ]
  },
  jarvis: {
    divisor: 48,
    weights: [
      { dx: 1, dy: 0, weight: 7 },
      { dx: 2, dy: 0, weight: 5 },
      { dx: -2, dy: 1, weight: 3 },
      { dx: -1, dy: 1, weight: 5 },
      { dx: 0, dy: 1, weight: 7 },
      { dx: 1, dy: 1, weight: 5 },
      { dx: 2, dy: 1, weight: 3 },
      { dx: -2, dy: 2, weight: 1 },
      { dx: -1, dy: 2, weight: 3 },
      { dx: 0, dy: 2, weight: 5 },
      { dx: 1, dy: 2, weight: 3 },
      { dx: 2, dy: 2, weight: 1 }
    ]
  }
};

// Retro Palette Presets
const PALETTES = {
  mono: [
    [0, 0, 0],
    [255, 255, 255]
  ],
  gameboy: [
    [15, 56, 15],     // darkest
    [48, 98, 48],
    [139, 172, 15],
    [155, 188, 15]    // brightest
  ],
  cga: [
    [0, 0, 0],
    [85, 255, 255],   // cyan
    [255, 85, 255],   // magenta
    [255, 255, 255]   // white
  ],
  pico8: [
    [0, 0, 0], [29, 43, 83], [126, 37, 83], [0, 135, 81],
    [171, 82, 54], [95, 87, 79], [194, 195, 199], [255, 241, 232],
    [255, 0, 77], [255, 163, 0], [255, 236, 39], [0, 228, 54],
    [41, 173, 255], [131, 118, 156], [255, 119, 168], [255, 204, 170]
  ]
};

// Find nearest color in palette using Euclidean distance in RGB
function findNearestPaletteColor(r, g, b, palette) {
  let bestDist = Infinity;
  let bestColor = palette[0];

  for (let i = 0; i < palette.length; i++) {
    const p = palette[i];
    const dr = r - p[0];
    const dg = g - p[1];
    const db = b - p[2];
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestColor = p;
    }
  }
  return bestColor;
}

class DitherEngine {
  // Apply error diffusion dithering (Floyd-Steinberg, Atkinson, Jarvis)
  static ditherErrorDiffusion(srcPixels, width, height, kernelName = 'floydSteinberg', paletteName = 'gameboy') {
    const palette = PALETTES[paletteName] || PALETTES.gameboy;
    const kernel = ERROR_KERNELS[kernelName] || ERROR_KERNELS.floydSteinberg;

    // Working buffer of float RGB values
    const buf = new Float32Array(width * height * 3);
    for (let i = 0; i < width * height; i++) {
      buf[i * 3 + 0] = srcPixels[i * 4 + 0];
      buf[i * 3 + 1] = srcPixels[i * 4 + 1];
      buf[i * 3 + 2] = srcPixels[i * 4 + 2];
    }

    const out = new Uint8ClampedArray(width * height * 4);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 3;
        const curR = buf[idx + 0];
        const curG = buf[idx + 1];
        const curB = buf[idx + 2];

        const nearest = findNearestPaletteColor(curR, curG, curB, palette);

        const outIdx = (y * width + x) * 4;
        out[outIdx + 0] = nearest[0];
        out[outIdx + 1] = nearest[1];
        out[outIdx + 2] = nearest[2];
        out[outIdx + 3] = 255;

        const errR = curR - nearest[0];
        const errG = curG - nearest[1];
        const errB = curB - nearest[2];

        // Diffuse error to neighboring pixels
        for (const w of kernel.weights) {
          const nx = x + w.dx;
          const ny = y + w.dy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            const nIdx = (ny * width + nx) * 3;
            const factor = w.weight / kernel.divisor;
            buf[nIdx + 0] += errR * factor;
            buf[nIdx + 1] += errG * factor;
            buf[nIdx + 2] += errB * factor;
          }
        }
      }
    }
    return out;
  }

  // Apply Bayer ordered dithering
  static ditherOrdered(srcPixels, width, height, matrixSize = 4, paletteName = 'gameboy') {
    const palette = PALETTES[paletteName] || PALETTES.gameboy;
    const bayer = generateBayerMatrix(matrixSize);
    const n = matrixSize;
    const out = new Uint8ClampedArray(width * height * 4);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const r = srcPixels[idx + 0];
        const g = srcPixels[idx + 1];
        const b = srcPixels[idx + 2];

        // Bayer threshold offset: centered around 0 in range [-0.5, 0.5] * spread
        const threshold = (bayer[y % n][x % n] + 0.5) / (n * n) - 0.5;
        const spread = 45; // threshold modulation amplitude

        const modR = Math.max(0, Math.min(255, r + threshold * spread));
        const modG = Math.max(0, Math.min(255, g + threshold * spread));
        const modB = Math.max(0, Math.min(255, b + threshold * spread));

        const nearest = findNearestPaletteColor(modR, modG, modB, palette);
        out[idx + 0] = nearest[0];
        out[idx + 1] = nearest[1];
        out[idx + 2] = nearest[2];
        out[idx + 3] = 255;
      }
    }
    return out;
  }
}

class DitherPaletteStudio {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.algorithm = 'floydSteinberg'; // 'floydSteinberg', 'atkinson', 'jarvis', 'bayer2', 'bayer4', 'bayer8'
    this.palette = 'gameboy';
    this.splitPos = 0.5; // split comparison slider [0..1]
    this.width = 320;
    this.height = 240;

    if (this.container) {
      this.initUI();
    }
  }

  initUI() {
    this.container.innerHTML = `
      <div class="dither-studio-wrapper">
        <header class="dither-header">
          <h2>Floyd-Steinberg & Bayer Ordered-Dithering Retro Studio</h2>
          <div class="dither-file-input">
            <label class="dither-upload-btn">
              Upload Image
              <input type="file" id="dither-file" accept="image/*" style="display:none;">
            </label>
          </div>
        </header>

        <div class="dither-controls-bar">
          <div class="dither-select-group">
            <label>Algorithm:</label>
            <select id="dither-algo-select">
              <option value="floydSteinberg">Floyd-Steinberg (16)</option>
              <option value="atkinson">Atkinson (8)</option>
              <option value="jarvis">Jarvis-Judice-Ninke (48)</option>
              <option value="bayer2">Bayer 2x2 Ordered</option>
              <option value="bayer4">Bayer 4x4 Ordered</option>
              <option value="bayer8">Bayer 8x8 Ordered</option>
            </select>
          </div>
          <div class="dither-select-group">
            <label>Palette:</label>
            <select id="dither-palette-select">
              <option value="gameboy">Nintendo Game Boy (4 Colors)</option>
              <option value="cga">IBM CGA Palette 1 (4 Colors)</option>
              <option value="pico8">Pico-8 (16 Colors)</option>
              <option value="mono">1-Bit Monochrome</option>
            </select>
          </div>
        </div>

        <div class="dither-canvas-card">
          <canvas id="dither-canvas" width="320" height="240"></canvas>
          <div class="dither-split-bar" id="dither-split"></div>
        </div>

        <div class="dither-footer">
          <span>Drag horizontally on canvas to adjust split comparison (Original vs Dithered)</span>
        </div>
      </div>
    `;

    this.bindEvents();
    this.renderProceduralScene();
  }

  bindEvents() {
    const algoSelect = this.container.querySelector('#dither-algo-select');
    algoSelect.addEventListener('change', (e) => {
      this.algorithm = e.target.value;
      this.applyDither();
    });

    const paletteSelect = this.container.querySelector('#dither-palette-select');
    paletteSelect.addEventListener('change', (e) => {
      this.palette = e.target.value;
      this.applyDither();
    });

    const canvas = this.container.querySelector('#dither-canvas');
    let isDragging = false;
    const updateSplit = (e) => {
      const rect = canvas.getBoundingClientRect();
      this.splitPos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      this.applyDither();
    };

    canvas.addEventListener('mousedown', (e) => {
      isDragging = true;
      updateSplit(e);
    });
    window.addEventListener('mousemove', (e) => {
      if (isDragging) updateSplit(e);
    });
    window.addEventListener('mouseup', () => {
      isDragging = false;
    });

    const fileInput = this.container.querySelector('#dither-file');
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (re) => {
        const img = new Image();
        img.onload = () => {
          this.loadCustomImage(img);
        };
        img.src = re.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  renderProceduralScene() {
    const canvas = this.container.querySelector('#dither-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Draw procedural test gradient and sphere scene
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.5, '#4338ca');
    grad.addColorStop(1, '#f43f5e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Glowing sphere
    const radial = ctx.createRadialGradient(160, 120, 10, 160, 120, 80);
    radial.addColorStop(0, '#ffffff');
    radial.addColorStop(0.3, '#38bdf8');
    radial.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(160, 120, 80, 0, Math.PI * 2);
    ctx.fill();

    this.originalImageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    this.applyDither();
  }

  loadCustomImage(img) {
    const canvas = this.container.querySelector('#dither-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    this.originalImageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    this.applyDither();
  }

  applyDither() {
    if (!this.originalImageData) return;
    const canvas = this.container.querySelector('#dither-canvas');
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    let dithered;
    if (this.algorithm.startsWith('bayer')) {
      const size = parseInt(this.algorithm.replace('bayer', ''), 10);
      dithered = DitherEngine.ditherOrdered(this.originalImageData.data, w, h, size, this.palette);
    } else {
      dithered = DitherEngine.ditherErrorDiffusion(this.originalImageData.data, w, h, this.algorithm, this.palette);
    }

    const composite = ctx.createImageData(w, h);
    const splitX = Math.round(this.splitPos * w);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (x < splitX) {
          // Left side: original image
          composite.data[idx + 0] = this.originalImageData.data[idx + 0];
          composite.data[idx + 1] = this.originalImageData.data[idx + 1];
          composite.data[idx + 2] = this.originalImageData.data[idx + 2];
          composite.data[idx + 3] = 255;
        } else {
          // Right side: dithered image
          composite.data[idx + 0] = dithered[idx + 0];
          composite.data[idx + 1] = dithered[idx + 1];
          composite.data[idx + 2] = dithered[idx + 2];
          composite.data[idx + 3] = 255;
        }
      }
    }

    ctx.putImageData(composite, 0, 0);

    // Render split line
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, h);
    ctx.stroke();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    generateBayerMatrix,
    ERROR_KERNELS,
    PALETTES,
    findNearestPaletteColor,
    DitherEngine,
    DitherPaletteStudio
  };
}

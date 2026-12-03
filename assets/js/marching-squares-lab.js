/**
 * Marching Squares Isoline Contour & Procedural Metaballs Renderer Engine
 * Pure Vanilla JS, HTML5 Canvas, CSS3. Zero external dependencies. Zero emojis.
 */

// Edge indexing convention for a square cell:
// Corners:
// c0 (top-left), c1 (top-right), c2 (bottom-right), c3 (bottom-left)
// Bitmask: (c0 > threshold ? 8 : 0) | (c1 > threshold ? 4 : 0) | (c2 > threshold ? 2 : 0) | (c3 > threshold ? 1 : 0)
// Edges:
// 0: Top edge (between c0 and c1)
// 1: Right edge (between c1 and c2)
// 2: Bottom edge (between c3 and c2)
// 3: Left edge (between c0 and c3)

// Marching Squares Lookup Table: returns array of line segments [edgeA, edgeB, ...]
const MARCHING_TABLE = {
  0: [],
  1: [[3, 2]],
  2: [[2, 1]],
  3: [[3, 1]],
  4: [[0, 1]],
  5: [[0, 3], [1, 2]], // Saddle disambiguation applied separately
  6: [[0, 2]],
  7: [[0, 3]],
  8: [[0, 3]],
  9: [[0, 2]],
  10: [[0, 1], [3, 2]], // Saddle disambiguation applied separately
  11: [[0, 1]],
  12: [[3, 1]],
  13: [[2, 1]],
  14: [[3, 2]],
  15: []
};

// Linear interpolation to find root between value vA at coord A and vB at coord B
function interpolateEdge(vA, vB, threshold) {
  if (Math.abs(vB - vA) < 1e-9) return 0.5;
  const t = (threshold - vA) / (vB - vA);
  return Math.max(0, Math.min(1, t));
}

class MarchingSquaresField {
  constructor(cols = 40, rows = 30, cellSize = 16) {
    this.cols = cols;
    this.rows = rows;
    this.cellSize = cellSize;
    this.grid = new Float32Array((cols + 1) * (rows + 1));
    this.threshold = 1.0;

    // Metaballs pool
    this.metaballs = [
      { x: 120, y: 140, vx: 1.8, vy: 1.4, radius: 45 },
      { x: 260, y: 200, vx: -1.5, vy: 1.6, radius: 55 },
      { x: 380, y: 160, vx: 1.2, vy: -1.7, radius: 50 },
      { x: 200, y: 320, vx: -1.4, vy: -1.2, radius: 60 }
    ];
  }

  getIndex(x, y) {
    return y * (this.cols + 1) + x;
  }

  getScalar(x, y) {
    if (x < 0 || x > this.cols || y < 0 || y > this.rows) return 0;
    return this.grid[this.getIndex(x, y)];
  }

  setScalar(x, y, val) {
    if (x >= 0 && x <= this.cols && y >= 0 && y <= this.rows) {
      this.grid[this.getIndex(x, y)] = val;
    }
  }

  // Update scalar field from metaballs: F(x, y) = sum( r_i^2 / ((x - x_i)^2 + (y - y_i)^2) )
  updateMetaballs(width, height) {
    // Update metaball positions
    for (const b of this.metaballs) {
      b.x += b.vx;
      b.y += b.vy;
      if (b.x - b.radius < 0 || b.x + b.radius > width) b.vx *= -1;
      if (b.y - b.radius < 0 || b.y + b.radius > height) b.vy *= -1;
    }

    // Populate grid scalar field
    for (let j = 0; j <= this.rows; j++) {
      const py = j * this.cellSize;
      for (let i = 0; i <= this.cols; i++) {
        const px = i * this.cellSize;
        let sum = 0;
        for (const b of this.metaballs) {
          const dx = px - b.x;
          const dy = py - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 1e-4) sum += 100;
          else sum += (b.radius * b.radius) / distSq;
        }
        this.setScalar(i, j, sum);
      }
    }
  }

  // Generate all line segments for given threshold isoline
  generateContourSegments(threshold = this.threshold) {
    const segments = [];

    for (let j = 0; j < this.rows; j++) {
      for (let i = 0; i < this.cols; i++) {
        const x0 = i * this.cellSize;
        const y0 = j * this.cellSize;
        const x1 = x0 + this.cellSize;
        const y1 = y0 + this.cellSize;

        const v0 = this.getScalar(i, j);         // top-left
        const v1 = this.getScalar(i + 1, j);     // top-right
        const v2 = this.getScalar(i + 1, j + 1); // bottom-right
        const v3 = this.getScalar(i, j + 1);     // bottom-left

        let bitmask = 0;
        if (v0 >= threshold) bitmask |= 8;
        if (v1 >= threshold) bitmask |= 4;
        if (v2 >= threshold) bitmask |= 2;
        if (v3 >= threshold) bitmask |= 1;

        if (bitmask === 0 || bitmask === 15) continue;

        // Disambiguate saddle cases 5 and 10 via average cell value
        let cellLines = MARCHING_TABLE[bitmask];
        if (bitmask === 5) {
          const center = (v0 + v1 + v2 + v3) * 0.25;
          cellLines = center >= threshold ? [[0, 1], [3, 2]] : [[0, 3], [1, 2]];
        } else if (bitmask === 10) {
          const center = (v0 + v1 + v2 + v3) * 0.25;
          cellLines = center >= threshold ? [[0, 3], [1, 2]] : [[0, 1], [3, 2]];
        }

        // Compute edge intersection positions with linear interpolation
        const edgePoints = [
          { x: x0 + interpolateEdge(v0, v1, threshold) * this.cellSize, y: y0 }, // Top edge 0
          { x: x1, y: y0 + interpolateEdge(v1, v2, threshold) * this.cellSize }, // Right edge 1
          { x: x0 + interpolateEdge(v3, v2, threshold) * this.cellSize, y: y1 }, // Bottom edge 2
          { x: x0, y: y0 + interpolateEdge(v0, v3, threshold) * this.cellSize }  // Left edge 3
        ];

        for (const [eA, eB] of cellLines) {
          segments.push({
            p1: edgePoints[eA],
            p2: edgePoints[eB]
          });
        }
      }
    }
    return segments;
  }
}

class MarchingSquaresLab {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.field = new MarchingSquaresField(38, 26, 16);
    this.isRunning = true;
    this.showGrid = true;
    this.showCorners = false;
    this.showMultiBands = false;

    if (this.container) {
      this.initUI();
    }
  }

  initUI() {
    this.container.innerHTML = `
      <div class="marching-lab-wrapper">
        <header class="marching-header">
          <h2>Marching Squares Isoline & Procedural Metaballs Studio</h2>
          <div class="marching-controls">
            <button id="marching-toggle-run" class="marching-btn">Pause</button>
            <button id="marching-toggle-grid" class="marching-btn active">Grid</button>
            <button id="marching-toggle-bands" class="marching-btn">Topographic Bands</button>
          </div>
        </header>

        <div class="marching-canvas-card">
          <canvas id="marching-canvas" width="608" height="416"></canvas>
        </div>

        <div class="marching-settings">
          <label>Iso-threshold: <span id="val-iso">${this.field.threshold}</span></label>
          <input type="range" id="slider-iso" min="0.4" max="2.5" step="0.05" value="${this.field.threshold}">
        </div>
      </div>
    `;

    this.bindEvents();
    this.startLoop();
  }

  bindEvents() {
    const runBtn = this.container.querySelector('#marching-toggle-run');
    runBtn.addEventListener('click', () => {
      this.isRunning = !this.isRunning;
      runBtn.textContent = this.isRunning ? 'Pause' : 'Resume';
    });

    const gridBtn = this.container.querySelector('#marching-toggle-grid');
    gridBtn.addEventListener('click', () => {
      this.showGrid = !this.showGrid;
      gridBtn.classList.toggle('active', this.showGrid);
    });

    const bandsBtn = this.container.querySelector('#marching-toggle-bands');
    bandsBtn.addEventListener('click', () => {
      this.showMultiBands = !this.showMultiBands;
      bandsBtn.classList.toggle('active', this.showMultiBands);
    });

    const isoSlider = this.container.querySelector('#slider-iso');
    const isoLabel = this.container.querySelector('#val-iso');
    isoSlider.addEventListener('input', (e) => {
      this.field.threshold = parseFloat(e.target.value);
      isoLabel.textContent = this.field.threshold.toFixed(2);
    });
  }

  startLoop() {
    const canvas = this.container.querySelector('#marching-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const render = () => {
      requestAnimationFrame(render);
      if (this.isRunning) {
        this.field.updateMetaballs(canvas.width, canvas.height);
      }

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Render grid lines
      if (this.showGrid) {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1;
        for (let x = 0; x <= canvas.width; x += this.field.cellSize) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, canvas.height);
          ctx.stroke();
        }
        for (let y = 0; y <= canvas.height; y += this.field.cellSize) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(canvas.width, y);
          ctx.stroke();
        }
      }

      // Render contours
      if (this.showMultiBands) {
        // Multi-level topographic bands
        const bandLevels = [0.6, 0.9, 1.2, 1.6, 2.0];
        const bandColors = ['#0284c7', '#38bdf8', '#10b981', '#fbbf24', '#f43f5e'];
        bandLevels.forEach((lvl, idx) => {
          const segs = this.field.generateContourSegments(lvl);
          ctx.strokeStyle = bandColors[idx];
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (const seg of segs) {
            ctx.moveTo(seg.p1.x, seg.p1.y);
            ctx.lineTo(seg.p2.x, seg.p2.y);
          }
          ctx.stroke();
        });
      } else {
        // Single bright isoline
        const segments = this.field.generateContourSegments(this.field.threshold);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (const seg of segments) {
          ctx.moveTo(seg.p1.x, seg.p1.y);
          ctx.lineTo(seg.p2.x, seg.p2.y);
        }
        ctx.stroke();
      }
    };
    render();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    MARCHING_TABLE,
    interpolateEdge,
    MarchingSquaresField,
    MarchingSquaresLab
  };
}

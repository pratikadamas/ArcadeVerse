/**
 * Procedural 2D Marching Squares Topographic Contour Engine
 * Implements full 16-case Marching Squares lookup table with linear edge interpolation,
 * saddle-point resolution, 2D scalar field generation, and interactive elevation brush.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MarchingSquares = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  /**
   * Linear edge crossing interpolation between two values v1 and v2 relative to isovalue.
   * @param {number} isovalue
   * @param {number} v1
   * @param {number} v2
   * @returns {number} t in [0, 1]
   */
  function interpolateEdge(isovalue, v1, v2) {
    const diff = v2 - v1;
    if (Math.abs(diff) < 1e-6) return 0.5;
    return Math.max(0, Math.min(1, (isovalue - v1) / diff));
  }

  /**
   * Evaluates the 4-bit state (0-15) for a cell given corner scalar values.
   * Corners: c0 (top-left), c1 (top-right), c2 (bottom-right), c3 (bottom-left)
   */
  function getCellCase(c0, c1, c2, c3, isovalue) {
    let state = 0;
    if (c0 >= isovalue) state |= 1;
    if (c1 >= isovalue) state |= 2;
    if (c2 >= isovalue) state |= 4;
    if (c3 >= isovalue) state |= 8;
    return state;
  }

  /**
   * Returns segment edge endpoints for a cell based on its 4-bit state.
   * Edge indices: 0 = Top, 1 = Right, 2 = Bottom, 3 = Left
   */
  function getCellSegments(state, isovalue, c0, c1, c2, c3) {
    const tTop = interpolateEdge(isovalue, c0, c1);
    const tRight = interpolateEdge(isovalue, c1, c2);
    const tBottom = interpolateEdge(isovalue, c3, c2);
    const tLeft = interpolateEdge(isovalue, c0, c3);

    const edgePoints = [
      { x: tTop, y: 0 },       // Top (edge 0)
      { x: 1, y: tRight },     // Right (edge 1)
      { x: tBottom, y: 1 },    // Bottom (edge 2)
      { x: 0, y: tLeft }       // Left (edge 3)
    ];

    const segments = [];

    switch (state) {
      case 1:
      case 14:
        segments.push([edgePoints[3], edgePoints[0]]);
        break;
      case 2:
      case 13:
        segments.push([edgePoints[0], edgePoints[1]]);
        break;
      case 3:
      case 12:
        segments.push([edgePoints[3], edgePoints[1]]);
        break;
      case 4:
      case 11:
        segments.push([edgePoints[1], edgePoints[2]]);
        break;
      case 5:
        // Saddle case 1: disambiguate using center average
        const centerVal5 = (c0 + c1 + c2 + c3) * 0.25;
        if (centerVal5 >= isovalue) {
          segments.push([edgePoints[3], edgePoints[0]]);
          segments.push([edgePoints[1], edgePoints[2]]);
        } else {
          segments.push([edgePoints[0], edgePoints[1]]);
          segments.push([edgePoints[3], edgePoints[2]]);
        }
        break;
      case 6:
      case 9:
        segments.push([edgePoints[0], edgePoints[2]]);
        break;
      case 7:
      case 8:
        segments.push([edgePoints[3], edgePoints[2]]);
        break;
      case 10:
        // Saddle case 2
        const centerVal10 = (c0 + c1 + c2 + c3) * 0.25;
        if (centerVal10 >= isovalue) {
          segments.push([edgePoints[0], edgePoints[1]]);
          segments.push([edgePoints[3], edgePoints[2]]);
        } else {
          segments.push([edgePoints[3], edgePoints[0]]);
          segments.push([edgePoints[1], edgePoints[2]]);
        }
        break;
      default:
        // 0 and 15 produce no contour edges
        break;
    }

    return segments;
  }

  class TopoFieldEngine {
    constructor(cols = 40, rows = 40) {
      this.cols = cols;
      this.rows = rows;
      this.field = new Float32Array(cols * rows);
      this.numContours = 10;
      this.time = 0;
      this.generateField();
    }

    index(x, y) {
      return y * this.cols + x;
    }

    generateField() {
      const t = this.time;
      for (let y = 0; y < this.rows; y++) {
        for (let x = 0; x < this.cols; x++) {
          const nx = x / this.cols;
          const ny = y / this.rows;
          // Multi-frequency procedural elevation function
          const h1 = Math.sin(nx * 5 + t * 0.4) * Math.cos(ny * 5 - t * 0.3);
          const h2 = Math.sin((nx + ny) * 7 + t * 0.5) * 0.5;
          const dist = Math.hypot(nx - 0.5, ny - 0.5) * 2;
          const h3 = (1 - Math.min(1, dist)) * 0.8;
          this.field[this.index(x, y)] = (h1 + h2 + h3 + 1.5) / 3.0; // Normalized ~ [0, 1]
        }
      }
    }

    applyBrush(x, y, radius = 3, delta = 0.2) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const cx = x + dx;
          const cy = y + dy;
          if (cx >= 0 && cx < this.cols && cy >= 0 && cy < this.rows) {
            const dist = Math.hypot(dx, dy);
            if (dist <= radius) {
              const factor = (1 - dist / radius) * delta;
              this.field[this.index(cx, cy)] = Math.max(0, Math.min(1.5, this.field[this.index(cx, cy)] + factor));
            }
          }
        }
      }
    }

    renderContours(ctx, width, height, theme = 'emerald') {
      ctx.clearRect(0, 0, width, height);

      const cellW = width / (this.cols - 1);
      const cellH = height / (this.rows - 1);

      for (let level = 1; level <= this.numContours; level++) {
        const isovalue = level / (this.numContours + 1);

        if (theme === 'emerald') {
          ctx.strokeStyle = `hsl(${140 + level * 8}, 80%, ${35 + level * 4}%)`;
        } else if (theme === 'thermal') {
          ctx.strokeStyle = `hsl(${260 - level * 20}, 90%, 55%)`;
        } else {
          // Bathymetry
          ctx.strokeStyle = `hsl(${200 + level * 5}, 90%, ${30 + level * 5}%)`;
        }
        ctx.lineWidth = 1.5;

        for (let y = 0; y < this.rows - 1; y++) {
          for (let x = 0; x < this.cols - 1; x++) {
            const c0 = this.field[this.index(x, y)];
            const c1 = this.field[this.index(x + 1, y)];
            const c2 = this.field[this.index(x + 1, y + 1)];
            const c3 = this.field[this.index(x, y + 1)];

            const state = getCellCase(c0, c1, c2, c3, isovalue);
            if (state === 0 || state === 15) continue;

            const segs = getCellSegments(state, isovalue, c0, c1, c2, c3);
            const px = x * cellW;
            const py = y * cellH;

            for (let s = 0; s < segs.length; s++) {
              const pA = segs[s][0];
              const pB = segs[s][1];

              ctx.beginPath();
              ctx.moveTo(px + pA.x * cellW, py + pA.y * cellH);
              ctx.lineTo(px + pB.x * cellW, py + pB.y * cellH);
              ctx.stroke();
            }
          }
        }
      }
    }
  }

  function createStudio(container, options = {}) {
    if (!container) return null;

    const engine = new TopoFieldEngine(45, 45);

    container.innerHTML = `
      <div class="marching-squares-container">
        <div class="marching-squares-header">
          <h2 class="marching-squares-title">Marching Squares Topographic Contour Visualizer</h2>
          <span style="font-size:0.85rem;color:var(--topo-muted);">Iso-Surface Scalar Heightfields</span>
        </div>
        <div class="marching-squares-workspace">
          <div class="marching-squares-canvas-wrap">
            <canvas class="marching-squares-canvas" width="400" height="400"></canvas>
          </div>
          <div class="marching-squares-controls">
            <div class="marching-squares-group">
              <label class="marching-squares-label">Palette Theme</label>
              <select class="marching-squares-select" id="topo-theme-select">
                <option value="emerald" selected>Topographic Emerald</option>
                <option value="thermal">Thermal Infrared</option>
                <option value="bathymetry">Ocean Bathymetry</option>
              </select>
            </div>
            <div class="marching-squares-group">
              <label class="marching-squares-label">Contour Levels: <span id="topo-val-levels">10</span></label>
              <input type="range" class="marching-squares-range" id="topo-inp-levels" min="4" max="20" value="10" />
            </div>
            <div class="marching-squares-btn-row">
              <button class="marching-squares-btn" id="topo-btn-animate">Pause Wave</button>
              <button class="marching-squares-btn marching-squares-btn-secondary" id="topo-btn-reset">Reset</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('.marching-squares-canvas');
    const ctx = canvas.getContext('2d');
    const selectTheme = container.querySelector('#topo-theme-select');
    const inpLevels = container.querySelector('#topo-inp-levels');
    const valLevels = container.querySelector('#topo-val-levels');
    const btnAnimate = container.querySelector('#topo-btn-animate');
    const btnReset = container.querySelector('#topo-btn-reset');

    let currentTheme = 'emerald';
    let isAnimating = true;
    let animId = null;

    selectTheme.addEventListener('change', (e) => {
      currentTheme = e.target.value;
    });

    inpLevels.addEventListener('input', (e) => {
      engine.numContours = parseInt(e.target.value, 10);
      valLevels.textContent = e.target.value;
    });

    btnAnimate.addEventListener('click', () => {
      isAnimating = !isAnimating;
      btnAnimate.textContent = isAnimating ? 'Pause Wave' : 'Resume Wave';
    });

    btnReset.addEventListener('click', () => {
      engine.time = 0;
      engine.generateField();
    });

    canvas.addEventListener('mousedown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const gx = Math.floor((e.clientX - rect.left) * (engine.cols / rect.width));
      const gy = Math.floor((e.clientY - rect.top) * (engine.rows / rect.height));
      engine.applyBrush(gx, gy, 4, 0.25);
    });

    function loop() {
      if (isAnimating) {
        engine.time += 0.02;
        engine.generateField();
      }
      engine.renderContours(ctx, canvas.width, canvas.height, currentTheme);
      animId = requestAnimationFrame(loop);
    }

    animId = requestAnimationFrame(loop);

    return {
      engine,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
      }
    };
  }

  return {
    interpolateEdge,
    getCellCase,
    getCellSegments,
    TopoFieldEngine,
    createStudio
  };
}));

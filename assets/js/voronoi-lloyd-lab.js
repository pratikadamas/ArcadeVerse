/**
 * Voronoi Lloyd Relaxation & Centroidal Stipple Territory Generator Engine
 * Pure Vanilla JS, HTML5 Canvas. Zero external geometry libs. Zero emojis.
 */

// Compute polygon area and geometric centroid using standard shoelace formula
function computePolygonCentroid(polygon) {
  const n = polygon.length;
  if (n < 3) return { area: 0, cx: polygon[0]?.x || 0, cy: polygon[0]?.y || 0 };

  let signedArea = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < n; i++) {
    const p1 = polygon[i];
    const p2 = polygon[(i + 1) % n];
    const cross = p1.x * p2.y - p2.x * p1.y;
    signedArea += cross;
    cx += (p1.x + p2.x) * cross;
    cy += (p1.y + p2.y) * cross;
  }

  signedArea *= 0.5;
  if (Math.abs(signedArea) < 1e-9) {
    return { area: 0, cx: polygon[0].x, cy: polygon[0].y };
  }

  cx /= 6 * signedArea;
  cy /= 6 * signedArea;

  return {
    area: Math.abs(signedArea),
    cx,
    cy
  };
}

// Sutherland-Hodgman convex polygon clipping against half-plane: ax + by + c >= 0
function clipPolygonWithHalfPlane(polygon, a, b, c) {
  const out = [];
  const n = polygon.length;
  if (n === 0) return out;

  const isInside = (p) => a * p.x + b * p.y + c >= -1e-7;

  const intersect = (p1, p2) => {
    const d1 = a * p1.x + b * p1.y + c;
    const d2 = a * p2.x + b * p2.y + c;
    const t = d1 / (d1 - d2);
    return {
      x: p1.x + t * (p2.x - p1.x),
      y: p1.y + t * (p2.y - p1.y)
    };
  };

  for (let i = 0; i < n; i++) {
    const curr = polygon[i];
    const prev = polygon[(i + n - 1) % n];

    const currIn = isInside(curr);
    const prevIn = isInside(prev);

    if (currIn) {
      if (!prevIn) {
        out.push(intersect(prev, curr));
      }
      out.push(curr);
    } else if (prevIn) {
      out.push(intersect(prev, curr));
    }
  }

  return out;
}

// Compute Voronoi cells via intersecting half-plane perpendicular bisectors for each site
function computeVoronoiCells(sites, width, height) {
  const numSites = sites.length;
  const cells = [];

  for (let i = 0; i < numSites; i++) {
    const site = sites[i];
    // Start with bounding box polygon
    let poly = [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: height },
      { x: 0, y: height }
    ];

    for (let j = 0; j < numSites; j++) {
      if (i === j) continue;
      const other = sites[j];

      // Bisector perpendicular to line between site and other
      // Midpoint M = (site + other) / 2
      // Normal pointing towards site: N = site - other
      // Halfplane condition: (P - M) . (site - other) >= 0
      const mx = (site.x + other.x) * 0.5;
      const my = (site.y + other.y) * 0.5;
      const nx = site.x - other.x;
      const ny = site.y - other.y;
      const c = -(nx * mx + ny * my);

      poly = clipPolygonWithHalfPlane(poly, nx, ny, c);
      if (poly.length === 0) break;
    }

    const { area, cx, cy } = computePolygonCentroid(poly);
    cells.push({
      site,
      polygon: poly,
      area,
      centroid: { x: cx, y: cy }
    });
  }

  return cells;
}

// Calculate variance of an array of numbers
function calculateVariance(values) {
  if (values.length <= 1) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const sqDiffs = values.map(v => (v - mean) * (v - mean));
  return sqDiffs.reduce((sum, v) => sum + v, 0) / values.length;
}

class VoronoiLloydLab {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.width = 540;
    this.height = 380;
    this.sites = [];
    this.cells = [];
    this.iterationCount = 0;
    this.viewMode = 'biome'; // 'cells' or 'biome'

    this.initSites(45);
    if (this.container) {
      this.initUI();
    }
  }

  initSites(count = 45) {
    this.sites = [];
    this.iterationCount = 0;
    for (let i = 0; i < count; i++) {
      this.sites.push({
        x: Math.random() * (this.width - 20) + 10,
        y: Math.random() * (this.height - 20) + 10
      });
    }
    this.recompute();
  }

  recompute() {
    this.cells = computeVoronoiCells(this.sites, this.width, this.height);
  }

  // One step of Lloyd's relaxation: move each site to its cell centroid
  relaxStep() {
    this.cells.forEach(cell => {
      // Clamp within bounding box
      cell.site.x = Math.max(2, Math.min(this.width - 2, cell.centroid.x));
      cell.site.y = Math.max(2, Math.min(this.height - 2, cell.centroid.y));
    });
    this.iterationCount++;
    this.recompute();
  }

  getAreaVariance() {
    const areas = this.cells.map(c => c.area);
    return calculateVariance(areas);
  }

  initUI() {
    this.container.innerHTML = `
      <div class="voronoi-lab-wrapper">
        <header class="voronoi-header">
          <h2>Voronoi Lloyd Relaxation & Centroidal Territory Generator</h2>
          <div class="voronoi-actions">
            <button id="voronoi-step-btn" class="voronoi-btn">Relax 1x Step</button>
            <button id="voronoi-relax5-btn" class="voronoi-btn">Relax 5x</button>
            <button id="voronoi-reset-btn" class="voronoi-btn">Randomize Seeds</button>
            <button id="voronoi-toggle-view" class="voronoi-btn">Toggle Biome View</button>
          </div>
        </header>

        <div class="voronoi-canvas-card">
          <canvas id="voronoi-canvas" width="${this.width}" height="${this.height}"></canvas>
        </div>

        <div class="voronoi-status-bar">
          <span>Iterations: <strong id="val-iterations">${this.iterationCount}</strong></span>
          <span>Area Variance: <strong id="val-variance">${Math.round(this.getAreaVariance())}</strong></span>
          <span>Sites: <strong>${this.sites.length}</strong></span>
        </div>
      </div>
    `;

    this.bindEvents();
    this.render();
  }

  bindEvents() {
    const stepBtn = this.container.querySelector('#voronoi-step-btn');
    stepBtn.addEventListener('click', () => {
      this.relaxStep();
      this.render();
    });

    const relax5Btn = this.container.querySelector('#voronoi-relax5-btn');
    relax5Btn.addEventListener('click', () => {
      for (let i = 0; i < 5; i++) this.relaxStep();
      this.render();
    });

    const resetBtn = this.container.querySelector('#voronoi-reset-btn');
    resetBtn.addEventListener('click', () => {
      this.initSites(45);
      this.render();
    });

    const toggleViewBtn = this.container.querySelector('#voronoi-toggle-view');
    toggleViewBtn.addEventListener('click', () => {
      this.viewMode = this.viewMode === 'biome' ? 'cells' : 'biome';
      this.render();
    });

    // Add site on canvas click
    const canvas = this.container.querySelector('#voronoi-canvas');
    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.sites.push({ x, y });
      this.recompute();
      this.render();
    });
  }

  getBiomeColor(cell) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    const maxDist = Math.hypot(cx, cy);
    const distFromCenter = Math.hypot(cell.site.x - cx, cell.site.y - cy);
    const elevation = 1.0 - distFromCenter / (maxDist * 0.85);

    if (elevation < 0.25) return '#0284c7'; // Deep Ocean
    if (elevation < 0.35) return '#38bdf8'; // Shallow Water
    if (elevation < 0.45) return '#fde047'; // Sand
    if (elevation < 0.70) return '#16a34a'; // Grassland Forest
    if (elevation < 0.85) return '#78716c'; // Mountain Rock
    return '#f8fafc'; // Snow Peak
  }

  render() {
    const canvas = this.container.querySelector('#voronoi-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw Voronoi cells
    this.cells.forEach(cell => {
      if (cell.polygon.length < 3) return;

      ctx.beginPath();
      ctx.moveTo(cell.polygon[0].x, cell.polygon[0].y);
      for (let i = 1; i < cell.polygon.length; i++) {
        ctx.lineTo(cell.polygon[i].x, cell.polygon[i].y);
      }
      ctx.closePath();

      if (this.viewMode === 'biome') {
        ctx.fillStyle = this.getBiomeColor(cell);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.4)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Draw site point
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cell.site.x, cell.site.y, 3, 0, Math.PI * 2);
      ctx.fill();

      // If in wireframe view, draw centroid target in red
      if (this.viewMode === 'cells') {
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(cell.centroid.x, cell.centroid.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Update stats readout
    this.container.querySelector('#val-iterations').textContent = this.iterationCount;
    this.container.querySelector('#val-variance').textContent = Math.round(this.getAreaVariance());
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    computePolygonCentroid,
    clipPolygonWithHalfPlane,
    computeVoronoiCells,
    calculateVariance,
    VoronoiLloydLab
  };
}

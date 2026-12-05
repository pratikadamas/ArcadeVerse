/**
 * seam-carving-studio.js
 * Content-Aware Seam Carving & Dual-Gradient Energy Map Retargeting Studio.
 * Implements pure-JS ImageData dual-gradient energy map, cumulative DP cost matrix,
 * minimum-energy vertical/horizontal seam backtracking, protect/remove mask overlays,
 * and interactive Canvas studio UI.
 * Pure Vanilla JS / ImageData / CSS3 — zero external libs, zero emojis.
 */

'use strict';

class SeamCarver {
  /**
   * @param {number} width
   * @param {number} height
   * @param {Uint8ClampedArray} rgba - RGBA pixel buffer (length = width * height * 4)
   */
  constructor(width, height, rgba) {
    this.width = width;
    this.height = height;
    this.rgba = new Uint8ClampedArray(rgba);
    this.mask = new Int8Array(width * height); // 0=neutral, +1=protect, -1=remove
  }

  static createProceduralScene(width = 160, height = 100) {
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const sky = y < height * 0.55;
        let r = sky ? 25 + Math.floor((y / height) * 60) : 34;
        let g = sky ? 60 + Math.floor((x / width) * 40) : 95;
        let b = sky ? 130 : 52;

        // Salient foreground circle
        const dx = x - width * 0.5;
        const dy = y - height * 0.52;
        if (Math.hypot(dx, dy) < Math.min(width, height) * 0.2) {
          r = 240; g = 140; b = 40;
        }
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = 255;
      }
    }
    return new SeamCarver(width, height, rgba);
  }

  setMask(x, y, val) {
    if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
      this.mask[y * this.width + x] = val;
    }
  }

  /**
   * Compute dual-gradient energy map (Float64Array of length width * height).
   */
  computeEnergyMap() {
    const w = this.width;
    const h = this.height;
    const energy = new Float64Array(w * h);

    const getRGB = (x, y) => {
      const cx = Math.max(0, Math.min(w - 1, x));
      const cy = Math.max(0, Math.min(h - 1, y));
      const idx = (cy * w + cx) * 4;
      return [this.rgba[idx], this.rgba[idx + 1], this.rgba[idx + 2]];
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const m = this.mask[y * w + x];
        if (m === 1) { energy[y * w + x] = 1e6; continue; }
        if (m === -1) { energy[y * w + x] = -1e5; continue; }

        const [rx1, gx1, bx1] = getRGB(x - 1, y);
        const [rx2, gx2, bx2] = getRGB(x + 1, y);
        const [ry1, gy1, by1] = getRGB(x, y - 1);
        const [ry2, gy2, by2] = getRGB(x, y + 1);

        const dx2 = (rx2 - rx1) ** 2 + (gx2 - gx1) ** 2 + (bx2 - bx1) ** 2;
        const dy2 = (ry2 - ry1) ** 2 + (gy2 - gy1) ** 2 + (by2 - by1) ** 2;
        energy[y * w + x] = Math.sqrt(dx2 + dy2);
      }
    }
    return energy;
  }

  /**
   * Find minimum-energy vertical seam using dynamic programming.
   * Returns { seam: Int32Array(height), totalEnergy: number }.
   */
  findVerticalSeam(energyMap = null) {
    const w = this.width;
    const h = this.height;
    const energy = energyMap || this.computeEnergyMap();
    const dp = new Float64Array(w * h);
    const parent = new Int32Array(w * h);

    for (let x = 0; x < w; x++) dp[x] = energy[x];

    for (let y = 1; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let bestPrev = x;
        let bestVal = dp[(y - 1) * w + x];
        if (x > 0 && dp[(y - 1) * w + (x - 1)] < bestVal) {
          bestVal = dp[(y - 1) * w + (x - 1)];
          bestPrev = x - 1;
        }
        if (x < w - 1 && dp[(y - 1) * w + (x + 1)] < bestVal) {
          bestVal = dp[(y - 1) * w + (x + 1)];
          bestPrev = x + 1;
        }
        dp[y * w + x] = energy[y * w + x] + bestVal;
        parent[y * w + x] = bestPrev;
      }
    }

    let minX = 0;
    let minTotal = dp[(h - 1) * w];
    for (let x = 1; x < w; x++) {
      if (dp[(h - 1) * w + x] < minTotal) {
        minTotal = dp[(h - 1) * w + x];
        minX = x;
      }
    }

    const seam = new Int32Array(h);
    let curX = minX;
    for (let y = h - 1; y >= 0; y--) {
      seam[y] = curX;
      curX = parent[y * w + curX];
    }
    return { seam, totalEnergy: minTotal };
  }

  /**
   * Remove one vertical seam, reducing width by 1.
   */
  removeVerticalSeam(seam) {
    if (this.width <= 1) return false;
    const newW = this.width - 1;
    const h = this.height;
    const nextRgba = new Uint8ClampedArray(newW * h * 4);
    const nextMask = new Int8Array(newW * h);

    for (let y = 0; y < h; y++) {
      const skipX = seam[y];
      let dstX = 0;
      for (let x = 0; x < this.width; x++) {
        if (x === skipX) continue;
        const srcIdx = (y * this.width + x) * 4;
        const dstIdx = (y * newW + dstX) * 4;
        nextRgba[dstIdx] = this.rgba[srcIdx];
        nextRgba[dstIdx + 1] = this.rgba[srcIdx + 1];
        nextRgba[dstIdx + 2] = this.rgba[srcIdx + 2];
        nextRgba[dstIdx + 3] = this.rgba[srcIdx + 3];
        nextMask[y * newW + dstX] = this.mask[y * this.width + x];
        dstX++;
      }
    }

    this.width = newW;
    this.rgba = nextRgba;
    this.mask = nextMask;
    return true;
  }
}

class SeamCarvingStudio {
  constructor(containerId = 'seam-carving-studio') {
    this.viewMode = 'retargeted'; // 'original' | 'energy' | 'seam' | 'retargeted'
    this.carver = SeamCarver.createProceduralScene(160, 100);
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._buildUI();
    this._render();
  }

  _buildUI() {
    this._container.innerHTML = '';
    this._container.className = 'scs-studio';

    const bar = document.createElement('div');
    bar.className = 'scs-controls';

    ['original', 'energy', 'seam', 'retargeted'].forEach(mode => {
      const btn = document.createElement('button');
      btn.className = 'scs-btn';
      btn.textContent = mode.toUpperCase();
      btn.addEventListener('click', () => {
        this.viewMode = mode;
        this._render();
      });
      bar.appendChild(btn);
    });

    const carveBtn = document.createElement('button');
    carveBtn.className = 'scs-btn scs-btn-accent';
    carveBtn.textContent = 'Carve 5 Seams';
    carveBtn.addEventListener('click', () => {
      for (let i = 0; i < 5; i++) {
        const { seam } = this.carver.findVerticalSeam();
        this.carver.removeVerticalSeam(seam);
      }
      this._render();
    });
    bar.appendChild(carveBtn);

    this._container.appendChild(bar);
    this._canvas = document.createElement('canvas');
    this._canvas.width = 320;
    this._canvas.height = 200;
    this._canvas.className = 'scs-canvas';
    this._container.appendChild(this._canvas);
    this._ctx = this._canvas.getContext('2d');
  }

  _render() {
    if (!this._ctx) return;
    const w = this.carver.width;
    const h = this.carver.height;
    this._canvas.width = w;
    this._canvas.height = h;
    const img = this._ctx.createImageData(w, h);

    if (this.viewMode === 'energy') {
      const e = this.carver.computeEnergyMap();
      for (let i = 0; i < w * h; i++) {
        const v = Math.min(255, Math.max(0, Math.round(e[i] * 0.8)));
        img.data[i * 4] = v;
        img.data[i * 4 + 1] = Math.round(v * 0.4);
        img.data[i * 4 + 2] = 255 - v;
        img.data[i * 4 + 3] = 255;
      }
    } else {
      img.data.set(this.carver.rgba);
      if (this.viewMode === 'seam') {
        const { seam } = this.carver.findVerticalSeam();
        for (let y = 0; y < h; y++) {
          const idx = (y * w + seam[y]) * 4;
          img.data[idx] = 255;
          img.data[idx + 1] = 0;
          img.data[idx + 2] = 85;
        }
      }
    }
    this._ctx.putImageData(img, 0, 0);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SeamCarver, SeamCarvingStudio };
}
if (typeof window !== 'undefined') {
  window.SeamCarver = SeamCarver;
  window.SeamCarvingStudio = SeamCarvingStudio;
  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('seam-carving-studio')) new SeamCarvingStudio('seam-carving-studio');
  });
}

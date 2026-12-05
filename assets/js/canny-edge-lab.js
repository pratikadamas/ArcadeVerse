/**
 * canny-edge-lab.js
 * Canny Edge Detector Pipeline Lab:
 * 1. Separable 5x5 Gaussian Blur
 * 2. Sobel Gx / Gy Gradient Magnitude & Quantized Angle (0, 45, 90, 135 deg)
 * 3. Non-Maximum Suppression (NMS)
 * 4. BFS Hysteresis Double-Threshold Edge Linking
 * Pure Vanilla JS / ImageData / CSS3 — zero external libs, zero emojis.
 */

'use strict';

class CannyPipeline {
  constructor(width, height, gray) {
    this.width = width;
    this.height = height;
    this.gray = new Float64Array(gray);
  }

  static createTestPattern(width = 160, height = 120) {
    const gray = new Float64Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let v = 30;
        if (x > width * 0.2 && x < width * 0.5 && y > height * 0.2 && y < height * 0.8) v = 220;
        if (Math.hypot(x - width * 0.72, y - height * 0.5) < 28) v = 200;
        gray[y * width + x] = v;
      }
    }
    return new CannyPipeline(width, height, gray);
  }

  gaussianBlur5x5() {
    const w = this.width, h = this.height;
    const kernel = [1, 4, 6, 4, 1]; // / 16
    const tmp = new Float64Array(w * h);
    const out = new Float64Array(w * h);
    const clamp = (v, max) => Math.max(0, Math.min(max, v));

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -2; k <= 2; k++) {
          sum += this.gray[y * w + clamp(x + k, w - 1)] * kernel[k + 2];
        }
        tmp[y * w + x] = sum / 16;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -2; k <= 2; k++) {
          sum += tmp[clamp(y + k, h - 1) * w + x] * kernel[k + 2];
        }
        out[y * w + x] = sum / 16;
      }
    }
    return out;
  }

  sobelGradient(blurred) {
    const w = this.width, h = this.height;
    const mag = new Float64Array(w * h);
    const dir = new Uint8Array(w * h); // 0, 45, 90, 135

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = (dx, dy) => blurred[(y + dy) * w + (x + dx)];
        const gx = -p(-1, -1) + p(1, -1) - 2 * p(-1, 0) + 2 * p(1, 0) - p(-1, 1) + p(1, 1);
        const gy = -p(-1, -1) - 2 * p(0, -1) - p(1, -1) + p(-1, 1) + 2 * p(0, 1) + p(1, 1);
        mag[y * w + x] = Math.hypot(gx, gy);

        let ang = (Math.atan2(gy, gx) * 180) / Math.PI;
        if (ang < 0) ang += 180;
        if ((ang < 22.5) || (ang >= 157.5)) dir[y * w + x] = 0;
        else if (ang < 67.5) dir[y * w + x] = 45;
        else if (ang < 112.5) dir[y * w + x] = 90;
        else dir[y * w + x] = 135;
      }
    }
    return { mag, dir };
  }

  nonMaxSuppression(mag, dir) {
    const w = this.width, h = this.height;
    const nms = new Float64Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const m = mag[idx];
        let q = 0, r = 0;
        const d = dir[idx];
        if (d === 0) { q = mag[idx + 1]; r = mag[idx - 1]; }
        else if (d === 45) { q = mag[(y - 1) * w + (x + 1)]; r = mag[(y + 1) * w + (x - 1)]; }
        else if (d === 90) { q = mag[(y + 1) * w + x]; r = mag[(y - 1) * w + x]; }
        else { q = mag[(y - 1) * w + (x - 1)]; r = mag[(y + 1) * w + (x + 1)]; }

        nms[idx] = (m >= q && m >= r) ? m : 0;
      }
    }
    return nms;
  }

  hysteresis(nms, lowThresh = 25, highThresh = 75) {
    const w = this.width, h = this.height;
    const edges = new Uint8Array(w * h); // 0=none, 1=weak, 2=strong
    const queue = [];

    for (let i = 0; i < w * h; i++) {
      if (nms[i] >= highThresh) {
        edges[i] = 2;
        queue.push(i);
      } else if (nms[i] >= lowThresh) {
        edges[i] = 1;
      }
    }

    for (let head = 0; head < queue.length; head++) {
      const idx = queue[head];
      const x = idx % w, y = Math.floor(idx / w);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
            const nIdx = ny * w + nx;
            if (edges[nIdx] === 1) {
              edges[nIdx] = 2;
              queue.push(nIdx);
            }
          }
        }
      }
    }

    const out = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) out[i] = edges[i] === 2 ? 255 : 0;
    return out;
  }

  run(lowThresh = 25, highThresh = 75) {
    const blurred = this.gaussianBlur5x5();
    const { mag, dir } = this.sobelGradient(blurred);
    const nms = this.nonMaxSuppression(mag, dir);
    const edges = this.hysteresis(nms, lowThresh, highThresh);
    return { blurred, mag, dir, nms, edges };
  }
}

class CannyEdgeLab {
  constructor(containerId = 'canny-edge-lab') {
    this.stage = 'edges';
    this.low = 25;
    this.high = 75;
    this.pipeline = CannyPipeline.createTestPattern(160, 120);
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._buildUI();
    this._render();
  }

  _buildUI() {
    this._container.innerHTML = '';
    this._container.className = 'cel-studio';
    const bar = document.createElement('div');
    bar.className = 'cel-controls';

    ['blurred', 'mag', 'nms', 'edges'].forEach(st => {
      const btn = document.createElement('button');
      btn.className = 'cel-btn';
      btn.textContent = st.toUpperCase();
      btn.addEventListener('click', () => { this.stage = st; this._render(); });
      bar.appendChild(btn);
    });

    this._container.appendChild(bar);
    this._canvas = document.createElement('canvas');
    this._canvas.width = 160;
    this._canvas.height = 120;
    this._canvas.className = 'cel-canvas';
    this._container.appendChild(this._canvas);
    this._ctx = this._canvas.getContext('2d');
  }

  _render() {
    if (!this._ctx) return;
    const res = this.pipeline.run(this.low, this.high);
    const data = res[this.stage];
    const w = this.pipeline.width, h = this.pipeline.height;
    const img = this._ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const v = Math.min(255, Math.max(0, Math.round(data[i])));
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    this._ctx.putImageData(img, 0, 0);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CannyPipeline, CannyEdgeLab };
}
if (typeof window !== 'undefined') {
  window.CannyPipeline = CannyPipeline;
  window.CannyEdgeLab = CannyEdgeLab;
  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('canny-edge-lab')) new CannyEdgeLab('canny-edge-lab');
  });
}

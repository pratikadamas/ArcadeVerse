/**
 * quadtree-image-codec.js
 * 2D Integral-Image (Summed-Area Table) O(1) region mean & variance
 * Quadtree Image Compressor.
 * Pure Vanilla JS / ImageData / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

class IntegralImage {
  constructor(width, height, grayPixels) {
    this.w = width;
    this.h = height;
    const stride = width + 1;
    this.sum = new Float64Array(stride * (height + 1));
    this.sqSum = new Float64Array(stride * (height + 1));

    for (let y = 1; y <= height; y++) {
      let rowSum = 0;
      let rowSq = 0;
      for (let x = 1; x <= width; x++) {
        const val = grayPixels[(y - 1) * width + (x - 1)];
        rowSum += val;
        rowSq += val * val;
        const idx = y * stride + x;
        this.sum[idx] = this.sum[(y - 1) * stride + x] + rowSum;
        this.sqSum[idx] = this.sqSum[(y - 1) * stride + x] + rowSq;
      }
    }
  }

  _queryTable(tbl, x, y, w, h) {
    const s = this.w + 1;
    const x1 = x, y1 = y, x2 = x + w, y2 = y + h;
    return tbl[y2 * s + x2] - tbl[y1 * s + x2] - tbl[y2 * s + x1] + tbl[y1 * s + x1];
  }

  regionStats(x, y, w, h) {
    const area = w * h;
    if (area <= 0) return { mean: 0, variance: 0, sum: 0 };
    const sum = this._queryTable(this.sum, x, y, w, h);
    const sq = this._queryTable(this.sqSum, x, y, w, h);
    const mean = sum / area;
    const variance = Math.max(0, sq / area - mean * mean);
    return { mean, variance, sum };
  }
}

function buildQuadtree(integral, x, y, w, h, varThreshold = 200, minSize = 2) {
  const stats = integral.regionStats(x, y, w, h);
  if (stats.variance <= varThreshold || w <= minSize || h <= minSize) {
    return [{ x, y, w, h, mean: stats.mean }];
  }
  const w1 = Math.floor(w / 2), w2 = w - w1;
  const h1 = Math.floor(h / 2), h2 = h - h1;
  const leaves = [];
  if (w1 > 0 && h1 > 0) leaves.push(...buildQuadtree(integral, x, y, w1, h1, varThreshold, minSize));
  if (w2 > 0 && h1 > 0) leaves.push(...buildQuadtree(integral, x + w1, y, w2, h1, varThreshold, minSize));
  if (w1 > 0 && h2 > 0) leaves.push(...buildQuadtree(integral, x, y + h1, w1, h2, varThreshold, minSize));
  if (w2 > 0 && h2 > 0) leaves.push(...buildQuadtree(integral, x + w1, y + h1, w2, h2, varThreshold, minSize));
  return leaves;
}

class QuadtreeImageCodecLab {
  constructor(containerId = 'quadtree-image-codec') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { IntegralImage, buildQuadtree, QuadtreeImageCodecLab };
}
if (typeof window !== 'undefined') {
  window.IntegralImage = IntegralImage;
  window.buildQuadtree = buildQuadtree;
  window.QuadtreeImageCodecLab = QuadtreeImageCodecLab;
}

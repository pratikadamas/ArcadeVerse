'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { IntegralImage, buildQuadtree } = require('../assets/js/quadtree-image-codec.js');

describe('IntegralImage & buildQuadtree', () => {
  it('matches brute-force region sum and variance', () => {
    const w = 8, h = 8;
    const pixels = new Float64Array(w * h);
    for (let i = 0; i < pixels.length; i++) pixels[i] = (i * 17) % 256;
    const ii = new IntegralImage(w, h, pixels);

    const rx = 2, ry = 1, rw = 4, rh = 5;
    let bSum = 0, bSq = 0;
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        const v = pixels[y * w + x];
        bSum += v;
        bSq += v * v;
      }
    }
    const bMean = bSum / (rw * rh);
    const bVar = bSq / (rw * rh) - bMean * bMean;
    const stats = ii.regionStats(rx, ry, rw, rh);
    assert.ok(Math.abs(stats.sum - bSum) < 1e-6);
    assert.ok(Math.abs(stats.variance - bVar) < 1e-6);
  });

  it('conserves total leaf area == width * height', () => {
    const w = 16, h = 16;
    const pixels = new Float64Array(w * h).map((_, i) => (i % 16) * 16);
    const ii = new IntegralImage(w, h, pixels);
    const leaves = buildQuadtree(ii, 0, 0, w, h, 50, 2);
    const totalArea = leaves.reduce((s, l) => s + l.w * l.h, 0);
    assert.strictEqual(totalArea, w * h);
  });
});

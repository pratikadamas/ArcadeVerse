'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { CannyPipeline } = require('../assets/js/canny-edge-lab.js');

describe('CannyPipeline — uniform image, NMS & hysteresis', () => {
  it('produces zero edges on a uniform flat image', () => {
    const flat = new Float64Array(20 * 20).fill(128);
    const cp = new CannyPipeline(20, 20, flat);
    const { edges } = cp.run(20, 60);
    const sum = edges.reduce((a, b) => a + b, 0);
    assert.strictEqual(sum, 0);
  });

  it('detects thin edges on a sharp step edge', () => {
    const w = 24, h = 24;
    const step = new Float64Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) step[y * w + x] = x < 12 ? 20 : 220;
    }
    const cp = new CannyPipeline(w, h, step);
    const { edges } = cp.run(25, 75);
    let edgeCount = 0;
    for (let x = 0; x < w; x++) if (edges[12 * w + x] === 255) edgeCount++;
    assert.ok(edgeCount >= 1 && edgeCount <= 2, `Expected thin 1-2px ridge, got ${edgeCount}`);
  });
});

const test = require('node:test');
const assert = require('node:assert/strict');
const LK = require('../assets/js/optical-flow-lk.js');

test('Lucas-Kanade recovers sub-pixel translation (u, v) on textured Gaussian', () => {
  const W = 32, H = 32;
  const I1 = new Float64Array(W * H);
  const I2 = new Float64Array(W * H);
  const shiftX = 0.6, shiftY = -0.4;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const r1 = (x - 16) * (x - 16) + (y - 16) * (y - 16);
      const r2 = (x - shiftX - 16) * (x - shiftX - 16) + (y - shiftY - 16) * (y - shiftY - 16);
      I1[y * W + x] = 200 * Math.exp(-r1 / 25);
      I2[y * W + x] = 200 * Math.exp(-r2 / 25);
    }
  }

  const flow = LK.lucasKanadePatch(I1, I2, W, H, 16, 16, 5);
  assert.equal(flow.valid, true);
  assert.ok(Math.abs(flow.u - shiftX) < 0.25, `Expected u~${shiftX}, got ${flow.u}`);
  assert.ok(Math.abs(flow.v - shiftY) < 0.25, `Expected v~${shiftY}, got ${flow.v}`);
});

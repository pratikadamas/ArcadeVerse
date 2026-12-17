const test = require('node:test');
const assert = require('node:assert/strict');
const {
  haltonJitter2D,
  rgbToYCoCg,
  yCoCgToRgb,
  varianceClampHistory
} = require('../assets/js/taa-variance-clamping.js');

test('Halton jitter stays inside (-0.5, 0.5) and RGB<->YCoCg round-trips cleanly', () => {
  for (let i = 0; i < 16; i += 1) {
    const j = haltonJitter2D(i);
    assert.ok(j.x > -0.5 && j.x < 0.5);
    assert.ok(j.y > -0.5 && j.y < 0.5);
  }
  const ycc = rgbToYCoCg(0.8, 0.3, 0.5);
  const rgb = yCoCgToRgb(ycc[0], ycc[1], ycc[2]);
  assert.ok(Math.abs(rgb[0] - 0.8) < 1e-12);
  assert.ok(Math.abs(rgb[1] - 0.3) < 1e-12);
  assert.ok(Math.abs(rgb[2] - 0.5) < 1e-12);
});

test('varianceClampHistory clamps outlier history inside neighborhood AABB', () => {
  const clamped = varianceClampHistory([0.9, 0.4, -0.4], [[0.2, 0, 0], [0.3, 0.1, 0], [0.25, -0.1, 0]], 1.0);
  assert.ok(clamped[0] <= 0.35 && clamped[0] >= 0.15);
});

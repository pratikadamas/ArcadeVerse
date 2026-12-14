const test = require('node:test');
const assert = require('node:assert/strict');
const { InkWashGrid } = require('../assets/js/vfx-ink-wash-reveal.js');

test('InkWashGrid normalizes anisotropy weights and conserves mass with zero NaNs', () => {
  const grid = new InkWashGrid(16, 16, [2, 1, 2, 1]);
  const weightSum = grid.weights.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(weightSum - 1) < 1e-6);

  grid.seed(8, 8, 10);
  const initialMass = grid.totalMass();
  for (let i = 0; i < 15; i++) grid.step(0.4);
  const afterMass = grid.totalMass();
  assert.ok(Math.abs(afterMass - initialMass) < 1e-4);
  assert.ok(grid.ink.every((v) => Number.isFinite(v) && v >= 0));
});

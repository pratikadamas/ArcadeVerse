const test = require('node:test');
const assert = require('node:assert/strict');
const { FluidGrid } = require('../assets/js/stable-fluids-2d.js');

test('StableFluids2D projection reduces velocity divergence and advects density', () => {
  const grid = new FluidGrid(16, 0.0001, 0.0001);
  grid.addDensity(8, 8, 100);
  grid.addVelocity(8, 8, 25, -15);
  const divBefore = grid.totalDivergence();
  grid.step(0.016);
  const divAfter = grid.totalDivergence();
  assert.ok(divAfter < divBefore, `Expected divergence ${divAfter} < ${divBefore}`);
  assert.ok(grid.density[grid.idx(9, 8)] > 0 || grid.density[grid.idx(8, 7)] > 0);
});

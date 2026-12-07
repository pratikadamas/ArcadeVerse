const test = require('node:test');
const assert = require('node:assert/strict');
const { createFluidSolver } = require('../assets/js/stable-fluids-smoke.js');

test('Stable-Fluids solver advects smoke density without NaN', () => {
  const solver = createFluidSolver(16, 0.0001, 0.0001);
  solver.addSource(8, 12, 25, 0, -2.5);
  for (let i = 0; i < 10; i++) solver.step(0.05);

  let totalDens = 0;
  for (let i = 0; i < solver.dens.length; i++) {
    assert.ok(Number.isFinite(solver.dens[i]));
    totalDens += solver.dens[i];
  }
  assert.ok(totalDens > 1.0, 'smoke density should remain positive');
});

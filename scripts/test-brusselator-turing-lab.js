const test = require('node:test');
const assert = require('node:assert/strict');
const Bruss = require('../assets/js/brusselator-turing-lab.js');

test('Brusselator homogeneous steady-state (u*=A, v*=B/A) remains invariant', () => {
  const A = 2.0, B = 4.5;
  const sim = Bruss.createGrid(16, A, B);
  for (let k = 0; k < 15; k++) Bruss.stepBrusselator(sim, 0.05);
  for (let i = 0; i < sim.u.length; i++) {
    assert.ok(Math.abs(sim.u[i] - A) < 1e-12);
    assert.ok(Math.abs(sim.v[i] - B / A) < 1e-12);
  }
});

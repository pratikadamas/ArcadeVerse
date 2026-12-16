const test = require('node:test');
const assert = require('node:assert/strict');
const { solveForceDensity, computeEquilibriumResidual, createSnelsonXModule } = require('../assets/js/tensegrity-force-density.js');

test('Force-density solver minimizes equilibrium residual and preserves positive cable tension', () => {
  const { nodes, members } = createSnelsonXModule(0, 0, 100, 1.5);
  solveForceDensity(nodes, members, 200);
  const res = computeEquilibriumResidual(nodes, members);
  assert.ok(res < 1e-4, `Expected residual < 1e-4, got ${res}`);
  assert.ok(members.filter((m) => m.type === 'cable').every((m) => m.q > 0));
});

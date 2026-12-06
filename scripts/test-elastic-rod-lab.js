const test = require('node:test');
const assert = require('node:assert/strict');
const Rod = require('../assets/js/elastic-rod-lab.js');

test('Straight rod has zero bending energy and buckled rod has positive bending energy', () => {
  const rod = Rod.createRod(12, 20);
  assert.ok(Rod.computeBendingEnergy(rod) < 1e-12, 'Straight rod must have 0 bending energy');

  for (let k = 0; k < 25; k++) Rod.stepRod(rod, 210);
  assert.ok(Rod.computeBendingEnergy(rod) > 0.01, 'Buckled rod must have positive bending energy');
});

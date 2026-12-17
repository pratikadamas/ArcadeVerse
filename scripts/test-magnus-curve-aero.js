const test = require('node:test');
const assert = require('node:assert/strict');
const { computeLiftCoeff, simulateTrajectory } = require('../assets/js/magnus-curve-aero.js');

test('computeLiftCoeff returns zero at zero spin and opposite signs for topspin vs backspin', () => {
  assert.equal(computeLiftCoeff(0, 0.037, 25), 0);
  assert.ok(computeLiftCoeff(120, 0.037, 25) > 0);
  assert.ok(computeLiftCoeff(-120, 0.037, 25) < 0);
});

test('simulateTrajectory shows backspin lifts higher than topspin and dissipates energy', () => {
  const back = simulateTrajectory({ omega: 140, steps: 100 });
  const top = simulateTrajectory({ omega: -140, steps: 100 });
  assert.ok(back.finalState.y > top.finalState.y);
  assert.ok(back.finalEnergy < back.initialEnergy);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { solvePgsContacts } = require('../assets/js/pgs-friction-stacker.js');

test('solvePgsContacts enforces Signorini non-negative normal impulse and Coulomb friction cone', () => {
  const mu = 0.4;
  const solved = solvePgsContacts([
    { invMass: 1.0, vn: -3.0, vt: 5.0 },
    { invMass: 1.0, vn: 1.0, vt: 2.0 }
  ], 25, mu);

  solved.forEach((c) => {
    assert.ok(c.lambdaN >= 0, 'Normal impulse must be non-negative');
    assert.ok(Math.abs(c.lambdaT) <= mu * c.lambdaN + 1e-9, 'Tangential impulse must stay inside friction cone');
  });
  assert.equal(solved[1].lambdaN, 0);
  assert.equal(solved[1].lambdaT, 0);
});

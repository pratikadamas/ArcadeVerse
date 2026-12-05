const test = require('node:test');
const assert = require('node:assert/strict');
const Electro = require('../assets/js/electrostatic-field-lab.js');

test('inverse-square Coulomb force and dipole symmetry', () => {
  const single = [{ x: 0, y: 0, q: 2 }];
  const f1 = Electro.computeFieldAndPotential(1, 0, single, 0);
  const f2 = Electro.computeFieldAndPotential(2, 0, single, 0);
  assert.ok(Math.abs(f1.mag / f2.mag - 4) < 1e-9, 'Field magnitude should follow 1/r^2');

  const dipole = [{ x: -1, y: 0, q: 1 }, { x: 1, y: 0, q: -1 }];
  const mid = Electro.computeFieldAndPotential(0, 0, dipole, 0);
  assert.ok(Math.abs(mid.v) < 1e-12, 'Dipole midplane potential should be 0');
  assert.ok(mid.ex > 0 && Math.abs(mid.ey) < 1e-12, 'Dipole midplane E-field points +x');
});

test('RK4 field line connects +q to -q and circular flux matches analytical 2*pi*q/R', () => {
  const dipole = [{ x: -1.5, y: 0, q: 1 }, { x: 1.5, y: 0, q: -1 }];
  const line = Electro.traceFieldLineRK4(-1.4, 0.05, dipole, { direction: 1, maxSteps: 300 });
  const end = line[line.length - 1];
  assert.ok(Math.hypot(end.x - 1.5, end.y) < 0.2, 'Field line should terminate near -q');

  const single = [{ x: 0, y: 0, q: 3 }];
  const flux = Electro.computeCircularFlux(0, 0, 2.0, single, 360);
  const expected = (2 * Math.PI * 3) / 2.0;
  assert.ok(Math.abs(flux - expected) < 1e-5, `Flux ${flux} vs ${expected}`);
});

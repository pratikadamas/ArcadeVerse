const test = require('node:test');
const assert = require('node:assert/strict');
const Catenary = require('../assets/js/catenary-arch-lab.js');

test('catenary y = a*cosh(x/a) and arc length L = 2*a*sinh(w/(2a))', () => {
  const a = 2.5;
  const w = 5.0;
  assert.ok(Math.abs(Catenary.catenaryY(0, a) - a) < 1e-12);
  const expectedL = 2 * a * Math.sinh(w / (2 * a));
  assert.ok(Math.abs(Catenary.catenaryArcLength(w, a) - expectedL) < 1e-12);
});

test('thrust-line exit outside middle-third triggers collapse', () => {
  const pts = Catenary.buildArchProfile(6, 3, 3, 0.6, 10);
  const ok = Catenary.evaluateThrustLineStability(pts, 0.6);
  assert.equal(ok.stable, true);

  pts[5].thrustY += 0.25; // Exceeds thickness / 6 = 0.1
  const bad = Catenary.evaluateThrustLineStability(pts, 0.6);
  assert.equal(bad.stable, false);
});

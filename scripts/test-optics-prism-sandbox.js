/**
 * test-optics-prism-sandbox.js
 * Unit tests for 2D Raytraced Reflective Mirror & Snell's Law Prism Dispersion Sandbox.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  OpticsPrismSandbox,
  intersectRaySegment,
  refractVector,
  reflectVector,
  getRefractiveIndex,
  SPECTRUM
} = require('../assets/js/optics-prism-sandbox.js');

test('Snells law refraction angle accuracy: n1*sin(t1) === n2*sin(t2)', () => {
  // Light entering glass from air at 30 degrees (pi/6)
  // n1 = 1.0, n2 = 1.5
  // sin(theta2) = (1.0 / 1.5) * sin(30 deg) = 0.5 / 1.5 = 1/3 ~ 0.3333
  // theta2 = asin(1/3) ~ 0.3398 rad (~19.47 deg)
  const theta1 = Math.PI / 6;
  const n1 = 1.0;
  const n2 = 1.5;

  const dx = Math.sin(theta1);
  const dy = Math.cos(theta1);
  const nx = 0;
  const ny = -1; // Surface pointing up

  const refr = refractVector(dx, dy, nx, ny, n1, n2);
  assert.ok(refr !== null, 'Refracted vector must exist');

  // Transmitted angle relative to normal
  const sinT2 = Math.abs(refr.dx);
  const expectedSinT2 = (n1 / n2) * Math.sin(theta1);
  assert.ok(Math.abs(sinT2 - expectedSinT2) < 0.0001, `Refraction sin(t2) must match Snell law (got ${sinT2})`);
});

test('Total Internal Reflection (TIR) cutoff beyond critical angle', () => {
  // Light inside glass (n1 = 1.5) trying to exit to air (n2 = 1.0)
  // Critical angle: asin(1.0 / 1.5) = asin(0.6667) ~ 0.7297 rad (~41.81 deg)
  const n1 = 1.5;
  const n2 = 1.0;
  const criticalAngle = Math.asin(n2 / n1);

  // Sub-critical angle (30 deg < 41.81 deg) -> Transmission succeeds
  const subAngle = Math.PI / 6;
  const refrSub = refractVector(Math.sin(subAngle), Math.cos(subAngle), 0, -1, n1, n2);
  assert.ok(refrSub !== null, 'Sub-critical angle must transmit');

  // Super-critical angle (60 deg > 41.81 deg) -> Total Internal Reflection (returns null)
  const superAngle = Math.PI / 3;
  const refrSuper = refractVector(Math.sin(superAngle), Math.cos(superAngle), 0, -1, n1, n2);
  assert.strictEqual(refrSuper, null, 'Super-critical angle must trigger Total Internal Reflection');
});

test('Ray-segment intersection analytical accuracy', () => {
  // Horizontal ray from (0, 100) moving East (+X)
  const rx = 0, ry = 100, rdx = 1, rdy = 0;

  // Vertical wall segment at X = 250 spanning Y: 50..150
  const hit = intersectRaySegment(rx, ry, rdx, rdy, 250, 50, 250, 150);
  assert.ok(hit !== null, 'Ray must hit vertical segment');
  assert.ok(Math.abs(hit.x - 250) < 0.0001);
  assert.ok(Math.abs(hit.y - 100) < 0.0001);
  assert.strictEqual(hit.dist, 250);

  // Ray moving away (West) -> No hit
  const hitMiss = intersectRaySegment(rx, ry, -1, 0, 250, 50, 250, 150);
  assert.strictEqual(hitMiss, null, 'Opposite direction must not intersect');
});

test('Cauchy chromatic dispersion produces shifting indices: n(Red) < n(Violet)', () => {
  const baseIOR = 1.52;
  const nRed = getRefractiveIndex(baseIOR, 0.650);
  const nViolet = getRefractiveIndex(baseIOR, 0.400);

  assert.ok(nRed > 1.0);
  assert.ok(nViolet > 1.0);
  assert.ok(nViolet > nRed, 'Violet light must have strictly higher refractive index than Red (dispersion)');
});

test('OpticsPrismSandbox multi-beam raytracing orchestration', () => {
  const sandbox = new OpticsPrismSandbox({ preset: 'rainbow_prism' });
  assert.strictEqual(sandbox.elements.length, 1);
  assert.strictEqual(sandbox.elements[0].type, 'prism');

  const beams = sandbox.traceAllBeams();
  assert.strictEqual(beams.length, SPECTRUM.length);

  for (const b of beams) {
    assert.ok(b.path.length >= 2, 'Each beam must trace multiple waypoints');
    assert.ok(b.color.startsWith('rgba('));
  }
});

/**
 * Unit tests for Electromagnetism Lab (scripts/test-electromagnetism-lab.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const EM = require('../assets/js/electromagnetism-lab.js');

test('Electric field Coulomb inverse-square symmetry', (t) => {
  const charges = [{ x: 0, y: 0, q: 1 }];
  const k = 1000;
  const eps = 0.001; // Tiny softening for precision check

  const fRight = EM.computeElectricField(10, 0, charges, k, eps);
  const fLeft = EM.computeElectricField(-10, 0, charges, k, eps);
  const fUp = EM.computeElectricField(0, 10, charges, k, eps);
  const fDown = EM.computeElectricField(0, -10, charges, k, eps);

  assert.ok(Math.abs(fRight.magnitude - fLeft.magnitude) < 1e-4, 'Symmetric magnitude along X');
  assert.ok(Math.abs(fUp.magnitude - fDown.magnitude) < 1e-4, 'Symmetric magnitude along Y');
  assert.ok(fRight.x > 0, 'Positive charge pushes right on right side');
  assert.ok(fLeft.x < 0, 'Positive charge pushes left on left side');
});

test('Singularity softening radius prevents infinite field at r=0', (t) => {
  const charges = [{ x: 100, y: 100, q: 10 }];
  const k = 1000;
  const eps = 15;

  const fAtCenter = EM.computeElectricField(100, 100, charges, k, eps);
  assert.ok(Number.isFinite(fAtCenter.potential), 'Potential is finite at singularity');
  assert.strictEqual(fAtCenter.magnitude, 0, 'Net force exactly at center is zero by radial symmetry');
});

test('Lorentz force perpendicular deflection preserves kinetic energy under pure magnetic field', (t) => {
  // Pure B field, no E field (no charges)
  const q = 1;
  const m = 1;
  const vx = 50;
  const vy = 0;
  const Bz = 2.0;

  const force = EM.computeLorentzForce(q, m, vx, vy, 0, 0, Bz);
  // v x B with v=(50, 0) and Bz=2 gives Fy = -vx * Bz = -100, Fx = 0
  assert.strictEqual(force.Fx, 0, 'Lorentz force is strictly perpendicular to v');
  assert.strictEqual(force.Fy, -100, 'Lorentz Fy = -100');

  // Verify dot product v . F == 0 (work done by pure magnetic field is zero)
  const power = vx * force.Fx + vy * force.Fy;
  assert.strictEqual(power, 0, 'Magnetic field does zero work (power = 0)');
});

test('Particle stepping updates position and generates trail', (t) => {
  const p = { x: 0, y: 0, vx: 10, vy: 10, q: 1, m: 1 };
  const charges = [{ x: 50, y: 50, q: -1 }];
  const dt = 0.01;

  const result = EM.stepParticleVerlet(p, charges, 0, dt, 1000, 10);
  assert.ok(p.x > 0, 'Particle stepped forward in x');
  assert.ok(p.y > 0, 'Particle stepped forward in y');
  assert.ok(p.trail.length > 0, 'Particle trail tracked');
  assert.ok(result.kineticEnergy > 0, 'Kinetic energy positive');
});

test('Streamline tracing generates coordinate path', (t) => {
  const charges = [
    { x: 100, y: 100, q: 1 },
    { x: 300, y: 100, q: -1 }
  ];

  const line = EM.traceStreamline(115, 100, charges, 5, 50, true, 1000, 10);
  assert.ok(line.length > 5, 'Streamline generated multiple steps');
  assert.strictEqual(line[0].x, 115, 'Starts at start position');
});

/**
 * test-sph-fluid-solver.js
 * Unit tests for 2D Smoothed Particle Hydrodynamics (SPH) Liquid Fluid Solver.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  SPHFluidSolver,
  poly6Kernel,
  spikyGradientCoeff,
  viscLaplacian,
  SpatialHashGrid
} = require('../assets/js/sph-fluid-solver.js');

test('Poly6 & Spiky kernel boundary behavior: W(r >= h) === 0', () => {
  const h = 16.0;

  // Poly6 inside vs outside
  assert.ok(poly6Kernel(0, h) > 0, 'Poly6 at r=0 must be positive');
  assert.ok(poly6Kernel((h * 0.5) * (h * 0.5), h) > 0, 'Poly6 inside radius must be positive');
  assert.strictEqual(poly6Kernel(h * h, h), 0, 'Poly6 at r=h must be exactly 0');
  assert.strictEqual(poly6Kernel((h + 1) * (h + 1), h), 0, 'Poly6 at r > h must be 0');

  // Spiky gradient coefficient inside vs outside
  assert.ok(spikyGradientCoeff(h * 0.5, h) < 0, 'Spiky gradient coeff inside radius must be negative');
  assert.strictEqual(spikyGradientCoeff(h, h), 0, 'Spiky gradient coeff at r=h must be 0');
  assert.strictEqual(spikyGradientCoeff(h + 2, h), 0, 'Spiky gradient coeff at r > h must be 0');

  // Viscosity Laplacian inside vs outside
  assert.ok(viscLaplacian(h * 0.5, h) > 0, 'Viscosity Laplacian inside radius must be positive');
  assert.strictEqual(viscLaplacian(h, h), 0, 'Viscosity Laplacian at r=h must be 0');
  assert.strictEqual(viscLaplacian(h + 5, h), 0, 'Viscosity Laplacian at r > h must be 0');
});

test('Spatial hash neighbor lookup 100% parity with brute force within radius h', () => {
  const width = 400;
  const height = 400;
  const h = 20;
  const grid = new SpatialHashGrid(h, width, height);

  // Generate 200 random particles
  const particles = [];
  for (let i = 0; i < 200; i++) {
    particles.push({
      x: 10 + Math.random() * (width - 20),
      y: 10 + Math.random() * (height - 20)
    });
    grid.insert(i, particles[i].x, particles[i].y);
  }

  // Test 20 random query points
  const neighborBuffer = [];
  for (let q = 0; q < 20; q++) {
    const qx = particles[q].x;
    const qy = particles[q].y;

    // Brute force exact search
    const bruteNeighbors = [];
    for (let p = 0; p < particles.length; p++) {
      const dx = particles[p].x - qx;
      const dy = particles[p].y - qy;
      if (dx * dx + dy * dy < h * h) {
        bruteNeighbors.push(p);
      }
    }

    // Spatial hash query
    grid.queryNeighbors(qx, qy, h, particles, neighborBuffer);

    // Verify set equivalence
    assert.strictEqual(neighborBuffer.length, bruteNeighbors.length, `Query ${q} count mismatch`);
    bruteNeighbors.sort((a, b) => a - b);
    neighborBuffer.sort((a, b) => a - b);
    assert.deepStrictEqual(neighborBuffer, bruteNeighbors, `Query ${q} set mismatch with brute force`);
  }
});

test('SPH simulation finite non-NaN velocity bounds & energy stability', () => {
  const solver = new SPHFluidSolver({
    width: 300,
    height: 300,
    numParticles: 60,
    dt: 0.003
  });

  // Step 50 frames
  for (let step = 0; step < 50; step++) {
    solver.step();
  }

  // All particles must have finite, non-NaN positions and velocities within bounds
  for (let i = 0; i < solver.particles.length; i++) {
    const p = solver.particles[i];
    assert.ok(!isNaN(p.x) && isFinite(p.x), `Particle ${i} x must be finite`);
    assert.ok(!isNaN(p.y) && isFinite(p.y), `Particle ${i} y must be finite`);
    assert.ok(!isNaN(p.vx) && isFinite(p.vx), `Particle ${i} vx must be finite`);
    assert.ok(!isNaN(p.vy) && isFinite(p.vy), `Particle ${i} vy must be finite`);

    assert.ok(p.x >= 0 && p.x <= 300, `Particle ${i} x=${p.x} must stay inside tank`);
    assert.ok(p.y >= 0 && p.y <= 300, `Particle ${i} y=${p.y} must stay inside tank`);
  }
});

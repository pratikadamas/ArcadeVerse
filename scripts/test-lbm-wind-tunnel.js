/**
 * test-lbm-wind-tunnel.js
 * Unit tests for Interactive 2D Lattice-Boltzmann D2Q9 Wind Tunnel Airfoil Vorticity Lab.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  LBMWindTunnel,
  computeEquilibrium,
  WEIGHTS,
  OPPOSITE,
  CX,
  CY
} = require('../assets/js/lbm-wind-tunnel.js');

test('D2Q9 equilibrium weights normalization: sum(w_i) === 1.0', () => {
  assert.strictEqual(WEIGHTS.length, 9);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += WEIGHTS[i];
  }
  assert.ok(Math.abs(sum - 1.0) < 0.000001, `Sum of D2Q9 weights must be 1.0 (got ${sum})`);

  // Equilibrium distribution at rest (ux=0, uy=0, rho=1.0) must exactly match weights
  for (let j = 0; j < 9; j++) {
    const eq = computeEquilibrium(j, 1.0, 0, 0);
    assert.strictEqual(eq, WEIGHTS[j]);
  }
});

test('Local mass conservation: sum(f_i) invariant under BGK collision', () => {
  const tunnel = new LBMWindTunnel({ nx: 30, ny: 20 });
  const idx = 10 * 30 + 10;
  const fBase = idx * 9;

  let massBefore = 0;
  for (let i = 0; i < 9; i++) {
    massBefore += tunnel.f[fBase + i];
  }

  // Single collision step
  tunnel.collideAndStream();

  // Density computed at cell
  const rhoAfter = tunnel.rho[idx];
  assert.ok(Math.abs(massBefore - rhoAfter) < 0.0001, 'Cell density after collision must match sum of incoming populations');
});

test('Exact velocity reversal on bounce-back solid barriers', () => {
  assert.strictEqual(OPPOSITE.length, 9);

  // Check opposite direction coordinates invert: CX[OPPOSITE[i]] === -CX[i]
  for (let i = 0; i < 9; i++) {
    const opp = OPPOSITE[i];
    assert.strictEqual(CX[opp], -CX[i] || 0, `CX opposite mismatch for direction ${i}`);
    assert.strictEqual(CY[opp], -CY[i] || 0, `CY opposite mismatch for direction ${i}`);
    assert.strictEqual(OPPOSITE[opp], i, `Opposite of opposite must be self for ${i}`);
  }

  const tunnel = new LBMWindTunnel({ nx: 20, ny: 20 });
  const barrierIdx = 5 * 20 + 5;
  tunnel.barrier[barrierIdx] = 1;

  // Set known non-zero population in East direction (index 1)
  tunnel.f[barrierIdx * 9 + 1] = 0.42;

  // Run collision
  tunnel.collideAndStream();

  // On solid cell, population from East (1) must reflect back into West (3)
  assert.ok(Math.abs(tunnel.fPost[barrierIdx * 9 + 3] - 0.42) < 0.0001, 'Bounce-back must reverse direction 1 -> 3');
});

test('LBMWindTunnel preset selection and simulation stepping', () => {
  const tunnel = new LBMWindTunnel({ nx: 60, ny: 30 });
  tunnel.setPresetObstacle('cylinder');

  let obstacleCount = 0;
  for (let i = 0; i < tunnel.barrier.length; i++) {
    if (tunnel.barrier[i] === 1) obstacleCount++;
  }
  assert.ok(obstacleCount > 0, 'Cylinder preset must place solid obstacle cells');

  // Step 20 cycles
  tunnel.step(20);

  // Flow should develop vorticity behind obstacle
  let maxVorticity = 0;
  for (let j = 0; j < tunnel.curl.length; j++) {
    const abs = Math.abs(tunnel.curl[j]);
    if (abs > maxVorticity) maxVorticity = abs;
  }
  assert.ok(maxVorticity > 0.001, 'Flow around obstacle must generate non-zero vorticity');
});

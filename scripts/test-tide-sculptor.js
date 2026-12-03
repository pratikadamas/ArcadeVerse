import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { WaveHeightfieldSolver, TideSculptorGame, TIDE_SCENARIOS } = require('../games/tide-sculptor_your-name/game.js');

describe('Tide Sculptor Coastal Physics & Simulation', () => {
  it('contains 10 coastal storm scenarios', () => {
    assert.strictEqual(TIDE_SCENARIOS.length, 10);
    TIDE_SCENARIOS.forEach(scen => {
      assert.ok(scen.id);
      assert.ok(scen.name);
      assert.ok(scen.budget > 0);
      assert.ok(scen.waveAmp > 0);
    });
  });

  it('wave heightfield propagates impulse across water cells', () => {
    const solver = new WaveHeightfieldSolver(20, 20);
    solver.addImpulse(10, 10, 5.0);

    assert.strictEqual(solver.h[solver.idx(10, 10)], 5.0);
    solver.step();

    // Energy spreads outward to neighboring cells (left, right, up, down)
    const neighborH = solver.h[solver.idx(11, 10)];
    assert.ok(neighborH > 0, 'Impulse should propagate to neighboring grid cell');
  });

  it('reflects waves off solid seawall barriers', () => {
    const solver = new WaveHeightfieldSolver(20, 20);
    solver.setBarrier(12, 10, 'SEAWALL');
    assert.strictEqual(solver.solidMap[solver.idx(12, 10)], 1);

    // Wave hits seawall
    solver.addImpulse(11, 10, 3.0);
    solver.step();

    // Seawall cell height remains 0 while reflecting backward
    assert.strictEqual(solver.h[solver.idx(12, 10)], 0);
  });

  it('dissipates wave energy over permeable reef cells', () => {
    const solver = new WaveHeightfieldSolver(20, 20);
    solver.setBarrier(10, 10, 'REEF');
    // High friction damping (0.70) in Float32Array
    assert.ok(Math.abs(solver.dampingMap[solver.idx(10, 10)] - 0.70) < 1e-4);
  });

  it('places defensive structures and deducts budget', () => {
    const game = new TideSculptorGame(720, 480);
    const initBudget = game.budget;
    const ok = game.placeStructure(20, 20, 'SEAWALL');

    assert.strictEqual(ok, true);
    assert.strictEqual(game.budget, initBudget - 120);
    assert.strictEqual(game.structures.length, 1);
  });
});

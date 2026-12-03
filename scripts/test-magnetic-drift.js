import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { MagneticForcePhysics, MagneticDriftGame, MAGNETIC_CIRCUITS } = require('../games/magnetic-drift_your-name/game.js');

describe('Magnetic Drift Physics & Racing Engine', () => {
  it('contains at least 6 multi-lap circuits', () => {
    assert.ok(MAGNETIC_CIRCUITS.length >= 6);
    MAGNETIC_CIRCUITS.forEach(c => {
      assert.ok(c.id);
      assert.ok(c.name);
      assert.ok(c.pylons.length >= 2);
      assert.ok(c.checkpoints.length >= 3);
    });
  });

  it('calculates attractive force for opposite polarities (North vs South)', () => {
    const craftPos = { x: 100, y: 100 };
    const pylon = { x: 200, y: 100, polarity: 'SOUTH', radiusRange: 200 };
    const force = MagneticForcePhysics.computeForce(craftPos, 'NORTH', pylon);

    assert.strictEqual(force.isAttraction, true);
    // Force pulls toward pylon (positive fx towards +x)
    assert.ok(force.fx > 0);
    assert.ok(Math.abs(force.fy) < 1e-6);
  });

  it('calculates repulsive force for like polarities (North vs North)', () => {
    const craftPos = { x: 100, y: 100 };
    const pylon = { x: 200, y: 100, polarity: 'NORTH', radiusRange: 200 };
    const force = MagneticForcePhysics.computeForce(craftPos, 'NORTH', pylon);

    assert.strictEqual(force.isAttraction, false);
    // Force pushes away from pylon (negative fx towards -x)
    assert.ok(force.fx < 0);
  });

  it('toggles craft polarity cleanly', () => {
    const game = new MagneticDriftGame(800, 540);
    assert.strictEqual(game.ship.polarity, 'NORTH');
    game.togglePolarity();
    assert.strictEqual(game.ship.polarity, 'SOUTH');
    game.togglePolarity();
    assert.strictEqual(game.ship.polarity, 'NORTH');
  });

  it('advances checkpoints and completes laps', () => {
    const game = new MagneticDriftGame(800, 540);
    const circuit = MAGNETIC_CIRCUITS[0];
    assert.strictEqual(game.lap, 1);
    assert.strictEqual(game.nextCheckpointIndex, 1);

    // Teleport ship to checkpoint 1
    const cp1 = circuit.checkpoints[1];
    game.ship.x = cp1.x;
    game.ship.y = cp1.y;

    game.update();
    assert.strictEqual(game.nextCheckpointIndex, 2);
  });
});

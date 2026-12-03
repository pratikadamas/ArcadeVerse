import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { GearTrainSolver, ClockworkEscapementGame, CLOCKWORK_LEVELS } = require('../games/clockwork-escapement_your-name/game.js');

describe('Clockwork Escapement Horology Gear Train Engine', () => {
  it('contains at least 12 horology timing levels', () => {
    assert.ok(CLOCKWORK_LEVELS.length >= 12);
    CLOCKWORK_LEVELS.forEach(lvl => {
      assert.ok(lvl.id);
      assert.ok(lvl.name);
      assert.ok(lvl.inputTeeth > 0);
      assert.ok(lvl.targetRatio !== 0);
    });
  });

  it('computes angular velocity and direction coupling w2 = -w1 * (N1 / N2)', () => {
    const gears = [
      { id: 0, x: 100, y: 100, teeth: 12, radius: 36, omega: null },
      { id: 1, x: 172, y: 100, teeth: 24, radius: 72, omega: null } // Pitch dist = 36 + 72 = 108
    ];
    // Adjust x for exact pitch distance
    gears[1].x = 100 + 36 + 72;

    const res = GearTrainSolver.solveGearTrain(gears, 0, 1.0);
    assert.strictEqual(res.isJammed, false);
    // w2 = -1.0 * (12 / 24) = -0.5
    assert.strictEqual(gears[1].omega, -0.5);
  });

  it('detects mechanical jams on conflicting angular velocities', () => {
    // 3 gears arranged in an odd cycle triangle where all 3 mesh simultaneously
    const r = 36;
    const gears = [
      { id: 0, x: 200, y: 150, teeth: 12, radius: r, omega: null },
      { id: 1, x: 200 + 2 * r, y: 150, teeth: 12, radius: r, omega: null },
      { id: 2, x: 200 + r, y: 150 + Math.sqrt(3) * r, teeth: 12, radius: r, omega: null }
    ];

    const res = GearTrainSolver.solveGearTrain(gears, 0, 1.0);
    assert.strictEqual(res.isJammed, true);
  });

  it('places gears on mounting plate pegs and updates train', () => {
    const game = new ClockworkEscapementGame(760, 520);
    const peg = game.pegs[0];
    const ok = game.placeGearOnPeg(peg.id, 24);

    assert.strictEqual(ok, true);
    assert.strictEqual(game.gears.length, 3); // Input + Output + Placed
  });
});

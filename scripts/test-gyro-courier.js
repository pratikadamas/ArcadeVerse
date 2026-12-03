import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { GyroPendulumPhysics, GyroCourierGame, GYRO_COURSES } = require('../games/gyro-courier_your-name/game.js');

describe('Gyro Courier Inverted Pendulum Physics Platformer', () => {
  it('contains at least 8 urban obstacle delivery courses', () => {
    assert.ok(GYRO_COURSES.length >= 8);
    GYRO_COURSES.forEach(c => {
      assert.ok(c.id);
      assert.ok(c.name);
      assert.ok(c.length >= 500);
      assert.ok(c.parcels >= 4);
    });
  });

  it('PID stabilizer assist drives lean angle back toward equilibrium', () => {
    const courier = { theta: 0.15, omega: 0, vx: 0, x: 100 };
    const inputs = { tiltLeft: false, tiltRight: false };

    // With theta = +0.15 (leaning forward), stabilizing torque pulls backward (negative alpha)
    const res = GyroPendulumPhysics.evaluateStep(courier, inputs, 0, 0.016);
    assert.ok(res.alpha < 0, 'Stabilizer should pull backward to counter forward tilt');
  });

  it('triggers tumble crash when tilt angle exceeds 48 degrees', () => {
    const courier = { theta: 0.95, omega: 0.2, vx: 2.0, x: 100 };
    const res = GyroPendulumPhysics.evaluateStep(courier, { tiltLeft: false, tiltRight: false }, 0, 0.016);

    assert.strictEqual(res.isTumbled, true);
  });

  it('transports parcels and detects delivery zone completion', () => {
    const game = new GyroCourierGame(800, 540);
    const course = GYRO_COURSES[0];

    assert.strictEqual(game.isDelivered, false);
    // Move courier into delivery zone
    game.courier.x = course.length + 10;
    game.update({ tiltLeft: false, tiltRight: false }, 0.016);

    assert.strictEqual(game.isDelivered, true);
  });
});

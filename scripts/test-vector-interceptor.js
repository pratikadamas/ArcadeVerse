import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { BallisticKinematics, VectorInterceptorGame, INTERCEPTOR_WAVES } = require('../games/vector-interceptor_your-name/game.js');

describe('Vector Interceptor Ballistic Defense Engine', () => {
  it('contains at least 10 escalating defense waves', () => {
    assert.ok(INTERCEPTOR_WAVES.length >= 10);
    INTERCEPTOR_WAVES.forEach(w => {
      assert.ok(w.wave);
      assert.ok(w.missiles >= 4);
      assert.ok(w.speed > 0);
    });
  });

  it('accurately predicts future projectile position under gravity', () => {
    // x(t) = x0 + vx*t, y(t) = y0 + vy*t + 0.5*g*t^2
    const pred = BallisticKinematics.predictPosition(100, 50, 2.0, 1.0, 0.1, 10);
    assert.strictEqual(pred.x, 100 + 20); // 120
    assert.strictEqual(pred.y, 50 + 10 + 0.5 * 0.1 * 100); // 65
  });

  it('detects flak burst shrapnel interception within blast radius', () => {
    const flak = { x: 200, y: 150 };
    const targetInside = { x: 215, y: 160 }; // dist ~ 18
    const targetOutside = { x: 300, y: 300 }; // dist ~ 180

    assert.strictEqual(BallisticKinematics.isIntercepted(flak, targetInside, 35), true);
    assert.strictEqual(BallisticKinematics.isIntercepted(flak, targetOutside, 35), false);
  });

  it('fires flak shells along dialed turret azimuth with fuse range', () => {
    const game = new VectorInterceptorGame(800, 540);
    assert.strictEqual(game.shells.length, 0);

    game.turret.angle = -Math.PI / 2; // Straight up
    game.turret.fuseDistance = 200;
    game.fireFlak();

    assert.strictEqual(game.shells.length, 1);
    assert.strictEqual(game.shells[0].timeRemaining > 0, true);
  });
});

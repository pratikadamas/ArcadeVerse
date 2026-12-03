import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { AcousticWaveSolver, EchoCavernGame, ECHO_CHAMBERS } = require('../games/echo-cavern_your-name/game.js');

describe('Echo Cavern Acoustic Stealth Engine', () => {
  it('contains at least 10 subterranean chambers', () => {
    assert.strictEqual(ECHO_CHAMBERS.length, 10);
    ECHO_CHAMBERS.forEach(ch => {
      assert.ok(ch.id);
      assert.ok(ch.name);
      assert.ok(ch.crystals >= 3);
      assert.ok(ch.stalkers >= 1);
    });
  });

  it('acoustic wavefront illuminates walls on collision', () => {
    const waves = [{ originX: 100, originY: 100, radius: 10, speed: 10, intensity: 1.0, decay: 0.98, isLoud: true }];
    const walls = [{ midX: 120, midY: 100, revealedAlpha: 0.0 }];
    const stalkers = [];

    // Advance wave to radius 20 (hits midX=120)
    AcousticWaveSolver.stepWaves(waves, walls, stalkers);
    assert.ok(walls[0].revealedAlpha > 0);
  });

  it('loud sonar ping alerts sound-sensitive stalkers to sound origin', () => {
    const waves = [{ originX: 50, originY: 50, radius: 95, speed: 10, intensity: 1.0, decay: 0.98, isLoud: true }];
    const walls = [];
    const stalkers = [{ x: 150, y: 50, state: 'CALM', targetX: 0, targetY: 0, alertTimer: 0 }];

    AcousticWaveSolver.stepWaves(waves, walls, stalkers);
    assert.strictEqual(stalkers[0].state, 'HUNTING');
    assert.strictEqual(stalkers[0].targetX, 50);
    assert.strictEqual(stalkers[0].targetY, 50);
  });

  it('collecting all crystals opens sanctuary exit portal', () => {
    const game = new EchoCavernGame(800, 540);
    assert.strictEqual(game.portal.isOpen, false);

    // Collect all crystals
    game.crystals.forEach(c => c.collected = true);
    game.update();

    assert.strictEqual(game.portal.isOpen, true);
  });
});

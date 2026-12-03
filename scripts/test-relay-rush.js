import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { OrbitalPhysics, RelayRushGame, RELAY_MISSIONS } = require('../games/relay-rush_your-name/game.js');

describe('Relay Rush Orbital Constellation Engine', () => {
  it('contains at least 8 mission levels with progressive targets', () => {
    assert.ok(RELAY_MISSIONS.length >= 8);
    RELAY_MISSIONS.forEach(m => {
      assert.ok(m.id);
      assert.ok(m.name);
      assert.ok(m.targetPackets > 0);
      assert.ok(m.maxSats >= 3);
    });
  });

  it('detects planetary occlusion line-of-sight raycasts correctly', () => {
    const planetRadius = 80;
    // Two opposite points on either side of planet (occluded)
    const p1 = { x: -150, y: 0 };
    const p2 = { x: 150, y: 0 };
    assert.strictEqual(OrbitalPhysics.isLineOfSightOccluded(p1, p2, planetRadius), true);

    // Two points on the same side with clear line of sight
    const p3 = { x: 150, y: 150 };
    const p4 = { x: 200, y: 100 };
    assert.strictEqual(OrbitalPhysics.isLineOfSightOccluded(p3, p4, planetRadius), false);
  });

  it('steps Keplerian orbit conserving distance in circular velocity', () => {
    const sat = { x: 200, y: 0, vx: 0, vy: Math.sqrt(350000 / 200) };
    const initR = Math.hypot(sat.x, sat.y);

    OrbitalPhysics.stepOrbit(sat, 350000, 0.02);
    const newR = Math.hypot(sat.x, sat.y);

    // Circular orbit radius stays close to 200
    assert.ok(Math.abs(newR - initR) < 0.1);
  });

  it('deploys satellites within mission caps and establishes links', () => {
    const game = new RelayRushGame(800, 540);
    const initCount = game.satellites.length;
    const ok = game.deploySatellite(220, Math.PI / 2);

    assert.strictEqual(ok, true);
    assert.strictEqual(game.satellites.length, initCount + 1);

    game.update(0.02);
    assert.ok(game.activeLinks.length >= 1);
  });
});

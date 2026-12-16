const test = require('node:test');
const assert = require('node:assert');
const { SubspaceSonarGame, MISSIONS } = require('../games/subspace-sonar_babin/game.js');

test('Acoustic attenuation reduces cross-thermocline noise by 65%', () => {
  const game = new SubspaceSonarGame(null);
  const thermoclineDepth = 120;

  // Case 1: Same layer (both surface, e.g. 50m and 80m) -> no attenuation (factor 1.0)
  const sameLayerNoise = game.computeAcousticDetection(50, 80, 100, thermoclineDepth);
  assert.strictEqual(sameLayerNoise, 100);

  // Case 2: Cross layer (surface 50m listener, deep 160m source) -> 65% attenuation (factor 0.35)
  const crossLayerNoise = game.computeAcousticDetection(50, 160, 100, thermoclineDepth);
  assert.strictEqual(crossLayerNoise, 35);
});

test('Active sonar ping reveals hidden enemies within acoustic wave radius', () => {
  const game = new SubspaceSonarGame(null);
  game.loadMission(0);

  const e1 = game.enemies[0];
  assert.strictEqual(e1.detectedTime, 0);

  // Trigger active ping
  game.triggerActivePing();
  assert.strictEqual(game.isPinging, true);
  assert.strictEqual(game.player.acousticSignature, 90);

  // Advance time so ping wavefront reaches enemy E1 at distance ~500px
  for (let i = 0; i < 100; i++) {
    game.update(0.02);
    if (e1.detectedTime > 0) break;
  }

  assert.strictEqual(e1.detectedTime > 0, true);
});

test('Wire-guided torpedo steering and wire detachment at max range', () => {
  const game = new SubspaceSonarGame(null);
  game.loadMission(0);

  game.launchTorpedo();
  assert.strictEqual(game.activeTorpedo !== null, true);
  assert.strictEqual(game.activeTorpedo.wireAttached, true);
  assert.strictEqual(game.player.torpedoes, 3);

  // Advance beyond max range 420
  for (let i = 0; i < 250; i++) {
    game.update(0.02);
  }

  // Either wire snapped or torpedo impacted/timed out
  if (game.activeTorpedo) {
    assert.strictEqual(game.activeTorpedo.distanceTraveled >= 420, true);
    assert.strictEqual(game.activeTorpedo.wireAttached, false);
  }
});

test('All 5 naval patrol missions define valid depth and enemies', () => {
  assert.strictEqual(MISSIONS.length, 5);

  MISSIONS.forEach((m, idx) => {
    assert.strictEqual(m.id, idx + 1);
    assert.strictEqual(m.thermoclineDepth >= 100, true);
    assert.strictEqual(m.enemies.length >= 2, true);
  });
});

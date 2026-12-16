const test = require('node:test');
const assert = require('node:assert');
const { LaserLoomGame, TRACKS } = require('../games/laser-loom_babin/game.js');

test('Rotating prism updates active deflector angle index cleanly (0..3)', () => {
  const game = new LaserLoomGame(null);
  assert.strictEqual(game.prismAngleIndex, 0); // Top

  game.rotatePrism(1);
  assert.strictEqual(game.prismAngleIndex, 1); // Right

  game.rotatePrism(1);
  assert.strictEqual(game.prismAngleIndex, 2); // Bottom

  game.rotatePrism(2);
  assert.strictEqual(game.prismAngleIndex, 0); // Rotates 180 degrees back to Top
});

test('Incoming beam deflection awards points, increases combo, and sets PERFECT judgment', () => {
  const game = new LaserLoomGame(null);
  game.loadTrack(0);

  // Spawn beam on lane 0 (Top)
  game.spawnBeam(0);
  assert.strictEqual(game.activeBeams.length, 1);

  // Set prism to lane 0
  game.prismAngleIndex = 0;

  // Advance beam until it enters hit detection radius (distance <= 36)
  game.activeBeams[0].distance = 25; // near target 24
  game.update(0.01);

  assert.strictEqual(game.combo, 1);
  assert.strictEqual(game.score > 0, true);
  assert.strictEqual(game.judgmentBanner, 'PERFECT');
  assert.strictEqual(game.health, 100);
});

test('Mismatched prism angle damages health and resets combo to 0', () => {
  const game = new LaserLoomGame(null);
  game.loadTrack(0);

  game.spawnBeam(1); // Lane 1 (Right)
  game.prismAngleIndex = 0; // Prism points Top (mismatch!)
  game.combo = 5;

  game.activeBeams[0].distance = 25;
  game.update(0.01);

  assert.strictEqual(game.combo, 0); // reset combo
  assert.strictEqual(game.health < 100, true);
  assert.strictEqual(game.judgmentBanner, 'MISS');
});

test('All 3 synth tracks define valid BPM and progressive beam sequences', () => {
  assert.strictEqual(TRACKS.length, 3);

  TRACKS.forEach((track, idx) => {
    assert.strictEqual(track.id, idx + 1);
    assert.strictEqual(track.bpm >= 100 && track.bpm <= 150, true);
    assert.strictEqual(track.beamSequence.length >= 15, true);
    track.beamSequence.forEach(b => {
      assert.strictEqual(b.lane >= 0 && b.lane <= 3, true);
      assert.strictEqual(b.beat >= 1, true);
    });
  });
});

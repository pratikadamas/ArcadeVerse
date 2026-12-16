/**
 * Unit tests for Chrono Heist (scripts/test-chrono-heist.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const CH = require('../games/chrono-heist_babin/game.js');

test('AABB overlap check detection', (t) => {
  const b1 = { x: 50, y: 50, w: 20, h: 20 };
  const b2 = { x: 60, y: 60, w: 20, h: 20 };
  const b3 = { x: 100, y: 100, w: 20, h: 20 };

  assert.strictEqual(CH.checkAABB(b1, b2), true, 'b1 and b2 overlap');
  assert.strictEqual(CH.checkAABB(b1, b3), false, 'b1 and b3 do not overlap');
});

test('AABB collision resolution pushes actor outside solid and grounds floor', (t) => {
  const actor = { x: 50, y: 95, w: 20, h: 30, vx: 0, vy: 50, grounded: false };
  const floor = { x: 0, y: 120, w: 200, h: 40 };

  // Actor bottom is 125, floor top is 120 (5px penetration)
  const resolved = CH.resolveAABBCollision(actor, floor);
  assert.strictEqual(resolved, true, 'Collision should be resolved');
  assert.strictEqual(actor.y, 90, 'Actor pushed up so bottom touches floor top');
  assert.strictEqual(actor.grounded, true, 'Actor is marked grounded');
  assert.strictEqual(actor.vy, 0, 'Vertical velocity reset to 0');
});

test('Ghost clone snapshot recording and replay alignment', (t) => {
  const dummyCanvas = { getContext: () => ({ fillRect: () => {}, strokeRect: () => {} }), width: 880, height: 520 };
  const game = new CH.Game(dummyCanvas, {});

  // Simulate 30 frames of movement
  game.keys['KeyD'] = true;
  for (let f = 0; f < 30; f++) {
    game.stepFixedTimestep();
  }

  assert.ok(game.currentRecording.length >= 30, 'Recorded 30 snapshots');
  assert.ok(game.player.x > STAGES_SPAWN_X, 'Player traveled forward');

  const snapshotAt15 = game.currentRecording[15];
  assert.ok(snapshotAt15.x > 0, 'Valid coordinate recorded');
  assert.ok(Number.isFinite(snapshotAt15.y), 'Valid vertical coordinate recorded');
});

test('Pressure plate toggle logic across player and ghost actors', (t) => {
  const sw = { id: 's1', x: 200, y: 100, w: 40, h: 10, pressed: false };
  const livePlayerAway = { x: 50, y: 100, w: 20, h: 20 };
  const ghostOnSwitch = { x: 210, y: 95, w: 20, h: 20 };

  // Live player alone doesn't trigger
  assert.strictEqual(CH.checkAABB(livePlayerAway, sw), false);

  // Ghost clone stands on switch
  assert.strictEqual(CH.checkAABB(ghostOnSwitch, sw), true, 'Ghost clone activates pressure plate');
});

test('All 8 multi-clone stages pass schema validation', (t) => {
  assert.strictEqual(CH.STAGES.length, 8, 'Exactly 8 curated heist stages');
  CH.STAGES.forEach((stg, idx) => {
    assert.strictEqual(stg.id, idx + 1, `Stage ${idx + 1} has valid ID`);
    assert.ok(stg.loopDuration >= 10.0, `Stage ${stg.id} has adequate loop duration`);
    assert.ok(stg.solids.length >= 3, `Stage ${stg.id} has solid boundary walls`);
    assert.ok(stg.switches.length >= 1, `Stage ${stg.id} has switches`);
    assert.ok(stg.gates.length >= 1, `Stage ${stg.id} has gates`);
    assert.ok(stg.vault.w > 0 && stg.vault.h > 0, `Stage ${stg.id} has valid vault`);
  });
});

var STAGES_SPAWN_X = CH.STAGES[0].spawn.x;

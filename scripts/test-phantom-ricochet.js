/**
 * Unit tests for Phantom Ricochet (scripts/test-phantom-ricochet.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const PR = require('../games/phantom-ricochet_babin/game.js');

test('Vector reflection math satisfies law of reflection', (t) => {
  // Incident vector going down-right (1, 1) hitting horizontal floor with normal (0, -1)
  const d = PR.normalize({ x: 1, y: 1 });
  const n = { x: 0, y: -1 };

  const r = PR.reflect(d, n);
  // Reflected vector should maintain x and invert y
  assert.ok(Math.abs(r.x - d.x) < 1e-6, 'Reflected x matches incident x');
  assert.ok(Math.abs(r.y - (-d.y)) < 1e-6, 'Reflected y is inverted');

  // Reflection magnitude preserved
  const lenR = Math.sqrt(r.x * r.x + r.y * r.y);
  assert.ok(Math.abs(lenR - 1.0) < 1e-6, 'Reflection vector is unit length');
});

test('Ray segment intersection with wall returns exact hit point and normal', (t) => {
  const origin = { x: 100, y: 100 };
  const dir = { x: 1, y: 0 }; // shooting right
  const maxDist = 500;
  const wallP1 = { x: 300, y: 0 };
  const wallP2 = { x: 300, y: 300 };

  const hit = PR.raySegmentIntersect(origin, dir, maxDist, wallP1, wallP2);
  assert.ok(hit !== null, 'Ray should intersect vertical wall');
  assert.strictEqual(Math.round(hit.point.x), 300);
  assert.strictEqual(Math.round(hit.point.y), 100);
  assert.strictEqual(Math.round(hit.dist), 200);
  assert.strictEqual(hit.normal.x, -1);
});

test('Multi-bounce ricochet path correctly reflects off walls', (t) => {
  const origin = { x: 100, y: 100 };
  const dir = { x: 1, y: 0 };
  const walls = [
    { p1: { x: 300, y: 0 }, p2: { x: 300, y: 400 } }, // first bounce
    { p1: { x: 0, y: 0 }, p2: { x: 0, y: 400 } }     // second bounce back
  ];

  const bounces = PR.castRicochetPath(origin, dir, walls, 2, 800);
  assert.ok(bounces.length >= 2, 'Should record at least 2 segments');
  assert.strictEqual(Math.round(bounces[0].end.x), 300);
});

test('Vision cone occlusion against walls blocks line of sight', (t) => {
  const p1 = { x: 100, y: 100 };
  const p2 = { x: 400, y: 100 };
  const occludingWall = [{ p1: { x: 250, y: 50 }, p2: { x: 250, y: 150 } }];
  const nonOccludingWall = [{ p1: { x: 250, y: 150 }, p2: { x: 250, y: 250 } }];

  assert.strictEqual(PR.hasLineOfSight(p1, p2, occludingWall), false, 'LOS blocked by obstacle');
  assert.strictEqual(PR.hasLineOfSight(p1, p2, nonOccludingWall), true, 'LOS clear when wall does not intersect');
});

test('Guard FSM state transitions from PATROL to SUSPICIOUS and ALERT', (t) => {
  const guard = {
    x: 200,
    y: 200,
    angle: 0, // facing right
    fovAngle: Math.PI / 4,
    visionRange: 300,
    state: 'PATROL',
    suspicion: 0
  };
  const playerInSight = { x: 300, y: 200 };
  const walls = [];

  // Update guard looking at player
  PR.updateGuardState(guard, playerInSight, walls, [], 0.1);
  assert.ok(guard.suspicion > 0, 'Suspicion increases when player is in sight');

  // Fast forward seeing player
  PR.updateGuardState(guard, playerInSight, walls, [], 0.8);
  assert.strictEqual(guard.state, 'ALERT', 'Guard transitions to ALERT on sustained view');
});

test('All 8 tactical levels pass schema validation', (t) => {
  assert.strictEqual(PR.LEVEL_STAGES.length, 8, 'Exactly 8 tactical infiltration stages');
  PR.LEVEL_STAGES.forEach((lvl, idx) => {
    assert.ok(lvl.id === idx + 1, `Stage ${idx + 1} has valid id`);
    assert.ok(lvl.walls.length >= 4, `Stage ${lvl.id} has perimeter walls`);
    assert.ok(lvl.guards.length >= 1, `Stage ${lvl.id} has guards`);
    assert.ok(lvl.ammo >= lvl.guards.length, `Stage ${lvl.id} has sufficient ammo`);
  });
});

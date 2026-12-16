/**
 * Unit tests for Echo Chamber (scripts/test-echo-chamber.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const EC = require('../games/echo-chamber_babin/game.js');

test('Ray-wall bounce reflection normals', (t) => {
  const d = { x: 1, y: 1 };
  const n = { x: 0, y: -1 };
  const r = EC.reflectVector(d, n);

  assert.strictEqual(r.x, 1, 'Horizontal velocity unaffected by horizontal floor');
  assert.strictEqual(r.y, -1, 'Vertical velocity inverted upon wall collision');
});

test('Ray segment collision detector hits boundary walls', (t) => {
  const origin = { x: 50, y: 50 };
  const dir = { x: 1, y: 0 };
  const p1 = { x: 200, y: 0 };
  const p2 = { x: 200, y: 100 };

  const hit = EC.raySegmentHit(origin, dir, 500, p1, p2);
  assert.ok(hit !== null, 'Hit detected');
  assert.strictEqual(Math.round(hit.point.x), 200);
  assert.strictEqual(hit.normal.x, -1);
});

test('Procedural maze generator creates valid reachability with keys and exit gate', (t) => {
  const maze = EC.generateProceduralMaze(8, 6, 1234);
  assert.ok(maze.walls.length > 20, 'Maze contains inner and outer walls');
  assert.strictEqual(maze.keys.length, 3, 'Exactly 3 key beacons placed');
  assert.ok(maze.exitGate.x > 0, 'Exit gate generated on map');
  assert.strictEqual(EC.checkMazeReachabilityBFS(maze), true, 'Maze components reachable');
});

test('Acoustic sonar pulse emits multi-bounce reflection paths', (t) => {
  const walls = [
    { p1: { x: 0, y: 0 }, p2: { x: 400, y: 0 } },
    { p1: { x: 400, y: 0 }, p2: { x: 400, y: 400 } },
    { p1: { x: 400, y: 400 }, p2: { x: 0, y: 400 } },
    { p1: { x: 0, y: 400 }, p2: { x: 0, y: 0 } }
  ];

  const sonar = EC.emitSonarRays({ x: 200, y: 200 }, walls, 24, 300, 2);
  assert.strictEqual(sonar.rayPaths.length, 24, 'Emitted 24 test rays');
  assert.ok(sonar.hitPoints.length >= 24, 'Recorded wall impact echo points');
});

/**
 * test-bsp-sector-renderer.js
 * Unit tests for Software 2D BSP Tree Doom-Style Sector Portal Renderer.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  BSPSectorRenderer,
  cross2D,
  pointOnSide,
  intersectLines,
  splitSegment,
  buildBSPTree,
  traverseBSP,
  MAP_PRESETS
} = require('../assets/js/bsp-sector-renderer.js');

test('Cross2D side-of-line classification math', () => {
  // Directed horizontal segment from (0, 0) to (10, 0)
  const line = { x1: 0, y1: 0, x2: 10, y2: 0 };

  // Point above line (0, 5) -> cross2D = (10 - 0)*(5 - 0) - (0 - 0)*(0 - 0) = 50 > 0 (Left/Front)
  assert.strictEqual(pointOnSide(line, 0, 5), 1);
  assert.ok(cross2D(line.x1, line.y1, line.x2, line.y2, 0, 5) > 0);

  // Point below line (0, -5) -> -50 < 0 (Right/Back)
  assert.strictEqual(pointOnSide(line, 0, -5), -1);

  // Point directly on line (5, 0) -> Coincident
  assert.strictEqual(pointOnSide(line, 5, 0), 0);
});

test('BSP segment splitting without degenerate fragments', () => {
  // Partition along horizontal line Y = 0 (infinite line passing through (0,0) to (10,0))
  const part = { x1: 0, y1: 0, x2: 10, y2: 0 };

  // Vertical segment crossing Y=0 from (5, -4) to (5, 6)
  const crossingSeg = { x1: 5, y1: -4, x2: 5, y2: 6, color: [255, 0, 0] };
  const split = splitSegment(part, crossingSeg);

  assert.ok(split !== null, 'Crossing segment must be split');
  assert.strictEqual(split.length, 2);

  // Intersection point must be at (5, 0)
  assert.ok(Math.abs(split[0].x2 - 5) < 0.0001);
  assert.ok(Math.abs(split[0].y2 - 0) < 0.0001);
  assert.ok(Math.abs(split[1].x1 - 5) < 0.0001);
  assert.ok(Math.abs(split[1].y1 - 0) < 0.0001);

  // Check non-zero lengths of both sub-segments
  const len0 = Math.hypot(split[0].x2 - split[0].x1, split[0].y2 - split[0].y1);
  const len1 = Math.hypot(split[1].x2 - split[1].x1, split[1].y2 - split[1].y1);
  assert.ok(len0 > 0.1, 'Fragment 0 must not be degenerate');
  assert.ok(len1 > 0.1, 'Fragment 1 must not be degenerate');
  assert.ok(Math.abs(len0 + len1 - 10) < 0.0001, 'Sum of fragments must equal original length');
});

test('BSP Tree front-to-back traversal ordering invariants', () => {
  // Two walls: Wall A at Y = 2, Wall B at Y = 6
  const segs = [
    { x1: -5, y1: 2, x2: 5, y2: 2, color: [100, 100, 100] },
    { x1: -5, y1: 6, x2: 5, y2: 6, color: [200, 200, 200] }
  ];

  const tree = buildBSPTree(segs);
  assert.ok(tree !== null);

  // Camera at (0, 0) looking forward towards positive Y
  // Wall at Y = 2 is CLOSER than wall at Y = 6.
  const orderedFromFront = traverseBSP(tree, 0, 0);
  assert.strictEqual(orderedFromFront.length, 2);
  assert.strictEqual(orderedFromFront[0].y1, 2, 'Closer wall must be traversed first');
  assert.strictEqual(orderedFromFront[1].y1, 6, 'Farther wall must be traversed second');

  // Camera at (0, 10) looking back towards negative Y
  // Now Wall at Y = 6 is CLOSER than wall at Y = 2.
  const orderedFromBack = traverseBSP(tree, 0, 10);
  assert.strictEqual(orderedFromBack.length, 2);
  assert.strictEqual(orderedFromBack[0].y1, 6, 'Wall at Y=6 is now closer to camera at Y=10');
  assert.strictEqual(orderedFromBack[1].y1, 2, 'Wall at Y=2 is now farther from camera at Y=10');
});

test('BSPSectorRenderer setup and preset loading', () => {
  const renderer = new BSPSectorRenderer({ mapName: 'hub_arena' });
  assert.ok(renderer.bspRoot !== null);
  assert.strictEqual(renderer.mapName, 'hub_arena');
  assert.ok(renderer.segments.length > 5);

  renderer.moveCamera(1.5, 0.5, 0.2);
  assert.notStrictEqual(renderer.camX, 0);
  assert.notStrictEqual(renderer.camY, -5);

  renderer.setMap('spiral_hall');
  assert.strictEqual(renderer.mapName, 'spiral_hall');
  assert.strictEqual(renderer.camX, 0);
});

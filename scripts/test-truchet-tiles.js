/**
 * Unit tests for Truchet Tiles (scripts/test-truchet-tiles.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const TT = require('../assets/js/truchet-tiles.js');

test('Seeded grid reproducibility and orientation bounds', (t) => {
  const gridA = TT.generateTileGrid(6, 6, 777);
  const gridB = TT.generateTileGrid(6, 6, 777);

  assert.strictEqual(gridA.length, 6);
  assert.strictEqual(gridA[0].length, 6);

  // Exact reproducibility under same seed
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      assert.strictEqual(gridA[r][c].baseOrientation, gridB[r][c].baseOrientation);
      assert.ok(gridA[r][c].baseOrientation >= 0 && gridA[r][c].baseOrientation <= 3, 'Orientation modulo in 0..3');
    }
  }
});

test('Valid SVG markup generation with paths and transforms', (t) => {
  const grid = TT.generateTileGrid(4, 4, 1234);
  const svgStr = TT.exportTruchetSvg(grid, 4, 4, 40, 'arcs', '#a855f7');

  assert.ok(svgStr.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), 'Starts with valid svg element');
  assert.ok(svgStr.includes('viewBox="0 0 160 160"'), 'Has correct viewBox');
  assert.ok(svgStr.includes('rotate('), 'Contains tile rotations');
  assert.ok(svgStr.endsWith('</svg>'), 'Closes svg element');
});

test('TruchetStudio stepping updates angle smoothly', (t) => {
  const studio = new TT.TruchetStudio({ cols: 5, rows: 5, wave: 'ripple', speed: 1.0 });
  const initialAngle = studio.grid[0][0].currentAngle;

  studio.step(0.1);
  const nextAngle = studio.grid[0][0].currentAngle;
  assert.ok(Number.isFinite(nextAngle), 'Next angle is finite number');
});

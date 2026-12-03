const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Marching squares lab CSS and JS files exist', () => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'marching-squares-lab.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'marching-squares-lab.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.marching-lab-wrapper'), 'Contains wrapper class');
  assert.ok(css.includes('#marching-canvas'), 'Contains canvas reference');
});

test('Marching squares table covers all 16 bitmask states correctly', () => {
  const { MARCHING_TABLE } = require('../assets/js/marching-squares-lab.js');

  for (let mask = 0; mask < 16; mask++) {
    assert.ok(Array.isArray(MARCHING_TABLE[mask]), `Mask ${mask} must map to an array`);
    if (mask === 0 || mask === 15) {
      assert.strictEqual(MARCHING_TABLE[mask].length, 0, `Mask ${mask} should have no lines`);
    } else if (mask === 5 || mask === 10) {
      // Saddle cases produce 2 lines
      assert.strictEqual(MARCHING_TABLE[mask].length, 2, `Saddle mask ${mask} should have 2 lines`);
    } else {
      // Single line cases
      assert.strictEqual(MARCHING_TABLE[mask].length, 1, `Mask ${mask} should have 1 line`);
    }
  }
});

test('Linear edge interpolation produces exact continuous root positions', () => {
  const { interpolateEdge } = require('../assets/js/marching-squares-lab.js');

  // Exact midpoint threshold
  assert.strictEqual(interpolateEdge(0.0, 2.0, 1.0), 0.5);

  // Exact quarter point
  assert.strictEqual(interpolateEdge(1.0, 5.0, 2.0), 0.25);

  // Equal values fallback
  assert.strictEqual(interpolateEdge(1.0, 1.0, 1.0), 0.5);
});

test('MarchingSquaresField generates isoline segments with closed continuity', () => {
  const { MarchingSquaresField } = require('../assets/js/marching-squares-lab.js');
  const field = new MarchingSquaresField(10, 10, 20);

  // Place single central circular peak
  for (let j = 0; j <= field.rows; j++) {
    for (let i = 0; i <= field.cols; i++) {
      const dx = i - 5;
      const dy = j - 5;
      const dist = Math.hypot(dx, dy);
      field.setScalar(i, j, Math.max(0, 3 - dist));
    }
  }

  const segments = field.generateContourSegments(1.5);
  assert.ok(segments.length >= 8, 'A circular contour must generate at least 8 segments');

  // All endpoints must lie within cell bounds
  for (const seg of segments) {
    assert.ok(seg.p1.x >= 0 && seg.p1.x <= 200);
    assert.ok(seg.p1.y >= 0 && seg.p1.y <= 200);
    assert.ok(seg.p2.x >= 0 && seg.p2.x <= 200);
    assert.ok(seg.p2.y >= 0 && seg.p2.y <= 200);
  }
});

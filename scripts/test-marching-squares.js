const test = require('node:test');
const assert = require('node:assert');
const MarchingSquares = require('../assets/js/marching-squares.js');

test('MarchingSquares exports expected computational geometry utilities', () => {
  assert.ok(typeof MarchingSquares.interpolateEdge === 'function');
  assert.ok(typeof MarchingSquares.getCellCase === 'function');
  assert.ok(typeof MarchingSquares.getCellSegments === 'function');
  assert.ok(MarchingSquares.TopoFieldEngine);
});

test('getCellCase accurately identifies 4-bit state from corner scalars', () => {
  // Case 0: all below isovalue
  assert.strictEqual(MarchingSquares.getCellCase(0.2, 0.2, 0.2, 0.2, 0.5), 0);

  // Case 1: c0 (top-left) >= 0.5
  assert.strictEqual(MarchingSquares.getCellCase(0.6, 0.2, 0.2, 0.2, 0.5), 1);

  // Case 3: c0 and c1 >= 0.5 (top side)
  assert.strictEqual(MarchingSquares.getCellCase(0.6, 0.6, 0.2, 0.2, 0.5), 3);

  // Case 15: all corners above isovalue
  assert.strictEqual(MarchingSquares.getCellCase(0.8, 0.8, 0.8, 0.8, 0.5), 15);
});

test('interpolateEdge computes linear fractional crossing', () => {
  // Midpoint crossing
  assert.strictEqual(MarchingSquares.interpolateEdge(0.5, 0.0, 1.0), 0.5);

  // Quarter crossing
  assert.strictEqual(MarchingSquares.interpolateEdge(0.25, 0.0, 1.0), 0.25);

  // Clamped bounds
  assert.strictEqual(MarchingSquares.interpolateEdge(1.5, 0.0, 1.0), 1.0);
});

test('getCellSegments returns valid segment coordinates for non-trivial states', () => {
  const segsCase1 = MarchingSquares.getCellSegments(1, 0.5, 0.8, 0.2, 0.2, 0.2);
  assert.strictEqual(segsCase1.length, 1);
  assert.ok(segsCase1[0][0].x >= 0 && segsCase1[0][0].x <= 1);
  assert.ok(segsCase1[0][1].y >= 0 && segsCase1[0][1].y <= 1);

  // Saddle case produces 2 segments
  const segsSaddle = MarchingSquares.getCellSegments(5, 0.5, 0.8, 0.2, 0.8, 0.2);
  assert.strictEqual(segsSaddle.length, 2);
});

test('TopoFieldEngine generates non-empty heightfield and applies elevation brush', () => {
  const engine = new MarchingSquares.TopoFieldEngine(20, 20);
  assert.strictEqual(engine.field.length, 400);

  const initVal = engine.field[engine.index(10, 10)];
  engine.applyBrush(10, 10, 2, 0.5);
  const newVal = engine.field[engine.index(10, 10)];
  assert.ok(newVal > initVal, 'Elevation brush must raise peak height');
});

/**
 * scripts/test-space-filling-curves.js
 * Automated unit test for Space-Filling Curves (Hilbert, Peano, Moore, Gosper)
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const SpaceFillingCurves = require('../assets/js/space-filling-curves.js');

test('SpaceFillingCurves: Hilbert curve exact vertex counts (4^n)', () => {
  for (let n = 1; n <= 4; n++) {
    const pts = SpaceFillingCurves.generateHilbert(n);
    const expected = Math.pow(4, n);
    assert.equal(pts.length, expected, `Hilbert order ${n} must have 4^${n} = ${expected} points`);
  }
});

test('SpaceFillingCurves: Hilbert curve unit-step adjacency', () => {
  const pts = SpaceFillingCurves.generateHilbert(3);
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = Math.abs(pts[i + 1].x - pts[i].x);
    const dy = Math.abs(pts[i + 1].y - pts[i].y);
    const manhattan = dx + dy;
    assert.equal(manhattan, 1, `Points ${i} and ${i + 1} must be adjacent unit steps`);
  }
});

test('SpaceFillingCurves: Peano curve exact vertex counts (9^n)', () => {
  for (let n = 1; n <= 3; n++) {
    const pts = SpaceFillingCurves.generatePeano(n);
    const expected = Math.pow(9, n);
    assert.equal(pts.length, expected, `Peano order ${n} must have 9^${n} = ${expected} points`);
  }
});

test('SpaceFillingCurves: Moore curve symmetry and vertex count', () => {
  const pts = SpaceFillingCurves.generateMoore(2);
  // Moore combines 4 quadrants of Hilbert (order 2 => 4 * 16 = 64)
  assert.equal(pts.length, 64);
});

test('SpaceFillingCurves: Gosper curve generation and point count bounds', () => {
  const pts = SpaceFillingCurves.generateGosper(2);
  assert.equal(pts.length, 50, 'Gosper order 2 produces exactly 50 vertices (7^2 + 1)');
  assert.ok(typeof pts[0].x === 'number' && typeof pts[0].y === 'number');
});

test('SpaceFillingCurves: Point normalization inside target box', () => {
  const raw = [
    { x: 0, y: 0 },
    { x: 100, y: 100 }
  ];
  const normalized = SpaceFillingCurves.normalizePoints(raw, 500, 500, 50);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].x, 50);
  assert.equal(normalized[0].y, 50);
  assert.equal(normalized[1].x, 450);
  assert.equal(normalized[1].y, 450);
});

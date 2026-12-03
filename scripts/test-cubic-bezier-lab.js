/**
 * Unit tests for Cubic Bezier Lab (scripts/test-cubic-bezier-lab.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const CBL = require('../assets/js/cubic-bezier-lab.js');

test('Endpoint constraints f(0) === 0 and f(1) === 1', (t) => {
  const p1x = 0.34, p2x = 0.64, p1y = 1.56, p2y = 1.0;

  assert.strictEqual(CBL.evaluateCubicBezier(p1x, p2x, p1y, p2y, 0.0), 0);
  assert.strictEqual(CBL.evaluateCubicBezier(p1x, p2x, p1y, p2y, 1.0), 1);
});

test('Linear equivalence when control points are on diagonal (0, 0, 1, 1)', (t) => {
  const testT = [0.1, 0.25, 0.5, 0.75, 0.9];
  testT.forEach(tVal => {
    const y = CBL.evaluateCubicBezier(0, 1, 0, 1, tVal);
    assert.ok(Math.abs(y - tVal) < 1e-3, `Linear equivalence holds at t=${tVal}`);
  });
});

test('X coordinates stay strictly clamped within [0, 1]', (t) => {
  // Input x out of bounds
  const clampedLow = CBL.evaluateCubicBezier(-0.5, 1.5, 0.2, 0.8, -0.2);
  const clampedHigh = CBL.evaluateCubicBezier(-0.5, 1.5, 0.2, 0.8, 1.4);

  assert.strictEqual(clampedLow, 0);
  assert.strictEqual(clampedHigh, 1);
});

test('CSS cubic-bezier string output formatting', (t) => {
  const css = CBL.formatCssBezier(0.34, 0.64, 1.56, 1.0);
  assert.strictEqual(css, 'cubic-bezier(0.34, 1.56, 0.64, 1.00)');
});

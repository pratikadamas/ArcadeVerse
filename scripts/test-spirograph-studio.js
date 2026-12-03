/**
 * Unit tests for Spirograph Studio (scripts/test-spirograph-studio.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const Spirograph = require('../assets/js/spirograph-studio.js');

test('GCD and period calculation', (t) => {
  assert.strictEqual(Spirograph.gcd(120, 80), 40, 'gcd(120, 80) should be 40');
  assert.strictEqual(Spirograph.gcd(105, 35), 35, 'gcd(105, 35) should be 35');
  assert.strictEqual(Spirograph.gcd(7, 13), 1, 'gcd(7, 13) should be 1');

  // Period = (r / gcd(R, r)) * 2 * pi
  // For R=120, r=80, gcd=40, rotations = 80/40 = 2 -> period = 4 * pi
  const period = Spirograph.calculatePeriod(120, 80);
  assert.ok(Math.abs(period - (4 * Math.PI)) < 1e-6, 'Period for R=120, r=80 should be 4*pi');

  // For R=105, r=35, gcd=35, rotations = 1 -> period = 2 * pi
  const period2 = Spirograph.calculatePeriod(105, 35);
  assert.ok(Math.abs(period2 - (2 * Math.PI)) < 1e-6, 'Period for R=105, r=35 should be 2*pi');
});

test('Hypotrochoid point evaluations', (t) => {
  // At theta = 0: x = (R - r) + d, y = 0
  const pt0 = Spirograph.getHypotrochoidPoint(120, 80, 50, 0);
  assert.strictEqual(Math.round(pt0.x), 90);
  assert.strictEqual(Math.round(pt0.y), 0);

  // Bounds should be finite and within expected geometry
  const bounds = Spirograph.calculateBounds('hypotrochoid', 120, 80, 50);
  assert.ok(bounds.width > 0, 'Width should be positive');
  assert.ok(bounds.height > 0, 'Height should be positive');
  assert.ok(bounds.maxX <= 120 + 80 + 50, 'MaxX within physical reach');
});

test('Epitrochoid point evaluations', (t) => {
  // At theta = 0: x = (R + r) - d, y = 0
  const pt0 = Spirograph.getEpitrochoidPoint(120, 80, 50, 0);
  assert.strictEqual(Math.round(pt0.x), 150);
  assert.strictEqual(Math.round(pt0.y), 0);

  const bounds = Spirograph.calculateBounds('epitrochoid', 120, 80, 50);
  assert.ok(bounds.width > 0, 'Width should be positive');
  assert.ok(bounds.height > 0, 'Height should be positive');
});

test('SVG path generation and standalone export', (t) => {
  const pathD = Spirograph.generateSvgPath('hypotrochoid', 120, 80, 50, 100);
  assert.ok(pathD.startsWith('M '), 'SVG path should start with M');
  assert.ok(pathD.endsWith('Z'), 'SVG path should close with Z');

  const svgStr = Spirograph.exportStandaloneSvg('hypotrochoid', 120, 80, 50);
  assert.ok(svgStr.includes('<svg xmlns="http://www.w3.org/2000/svg"'), 'Should contain svg tag');
  assert.ok(svgStr.includes('viewBox='), 'Should contain viewBox');
  assert.ok(svgStr.includes('<path d="M '), 'Should contain valid path tag');
});

test('SpirographStudio state stepping', (t) => {
  const studio = new Spirograph.SpirographStudio({
    R: 120,
    r: 80,
    d: 50,
    speed: 1.0
  });

  assert.strictEqual(studio.points.length, 0);
  const finished = studio.step(0.5);
  assert.strictEqual(finished, false);
  assert.ok(studio.points.length > 0, 'Should accumulate points');

  studio.step(100.0);
  assert.ok(studio.currentTheta >= studio.maxTheta, 'Should cap at maxTheta');
});

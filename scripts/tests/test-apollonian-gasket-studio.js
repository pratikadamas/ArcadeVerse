/**
 * Automated Unit Test Suite for ArcadeApollonianStudio
 * Issue #1814 - Descartes Circle Theorem Apollonian Fractal Gasket Complex Solver Studio
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ags = require('../../features/apollonian-gasket-studio_pratikadamas/feature.js');
const { Complex, Circle } = ags;

test('Complex algebraic library computes arithmetic and sqrt accurately', () => {
  const z = new Complex(3, 4);
  const root = z.sqrt();
  const squared = root.mul(root);

  assert.ok(Math.abs(squared.re - 3) < 1e-10);
  assert.ok(Math.abs(squared.im - 4) < 1e-10);

  const neg = new Complex(-9, 0).sqrt();
  assert.ok(Math.abs(neg.re) < 1e-10);
  assert.ok(Math.abs(neg.im - 3) < 1e-10);
});

test('Descartes curvature sum identity 2*(k1^2+k2^2+k3^2+k4^2) == (k1+k2+k3+k4)^2 holds', () => {
  const seeds = ags.buildSeedCircles('symmetric'); // (-1, 2, 2)
  const soddy = ags.solveDescartesCircles(seeds[0], seeds[1], seeds[2], 1);
  assert.equal(soddy.length, 2);

  for (const c4 of soddy) {
    const k1 = seeds[0].k;
    const k2 = seeds[1].k;
    const k3 = seeds[2].k;
    const k4 = c4.k;

    const lhs = 2 * (k1 * k1 + k2 * k2 + k3 * k3 + k4 * k4);
    const rhs = Math.pow(k1 + k2 + k3 + k4, 2);
    assert.ok(Math.abs(lhs - rhs) < 1e-6, `Descartes identity mismatch: ${lhs} != ${rhs}`);

    // Tangency invariant check against all 3 parent circles
    assert.equal(ags.areTangent(c4, seeds[0], 1e-4), true);
    assert.equal(ags.areTangent(c4, seeds[1], 1e-4), true);
    assert.equal(ags.areTangent(c4, seeds[2], 1e-4), true);
  }
});

test('Integral Apollonian seed (-1, 2, 2, 3) generates exact integer curvatures', () => {
  const circles = ags.generateApollonianGasket('symmetric', { maxDepth: 4, minRadius: 0.01 });
  assert.ok(circles.length > 15, 'Should generate multiple recursive Soddy circles');

  for (const c of circles) {
    const rounded = Math.round(c.k);
    assert.ok(Math.abs(c.k - rounded) < 1e-4, `Expected integer curvature in (-1,2,2,3) packing, got ${c.k}`);
  }
});

test('Bugle (-6, 11, 14, 15) and External Trio generate valid SVG export', () => {
  const bugleCircles = ags.generateApollonianGasket('bugle', { maxDepth: 3, minRadius: 0.005 });
  assert.ok(bugleCircles.length > 5);
  assert.ok(bugleCircles.some((c) => Math.round(c.k) === 15), 'Bugle seed must produce k=15 circle');

  const svg = ags.exportGasketSvg(bugleCircles, 'neon');
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('<circle cx='));
  assert.ok(svg.endsWith('</svg>'));
});

test('Ensures zero Unicode emojis across all apollonian-gasket-studio files', () => {
  const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/u;

  const filesToCheck = [
    'features/apollonian-gasket-studio_pratikadamas/feature.js',
    'features/apollonian-gasket-studio_pratikadamas/feature.css',
    'scripts/tests/test-apollonian-gasket-studio.js'
  ];

  for (const relPath of filesToCheck) {
    const fullPath = path.join(__dirname, '../..', relPath);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Found forbidden Unicode emoji in ${relPath}`);
  }
});

/**
 * Automated Unit Test Suite for ArcadePoissonStipple
 * Issue #1811 - Bridson Poisson-Disc Blue-Noise Sampling & Weighted Stipple Art Generator
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const psl = require('../../features/poisson-stipple-lab_pratikadamas/feature.js');

test('bridsonPoissonSample enforces strict minimum Euclidean separation dist(p_i, p_j) >= r - 1e-6', () => {
  const r = 18;
  const res = psl.bridsonPoissonSample(400, 300, r, 30, { seed: 42, recordSteps: true });

  assert.ok(res.points.length > 50, 'Should pack substantial blue-noise points');
  assert.ok(Math.abs(res.cellSize - r / Math.SQRT2) < 1e-9);
  assert.equal(res.cols, Math.ceil(400 / res.cellSize));
  assert.equal(res.rows, Math.ceil(300 / res.cellSize));
  assert.equal(res.steps.length, res.points.length);

  for (let i = 0; i < res.points.length; i++) {
    const a = res.points[i];
    assert.ok(a.x >= 0 && a.x < 400);
    assert.ok(a.y >= 0 && a.y < 300);
    for (let j = i + 1; j < res.points.length; j++) {
      const b = res.points[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(dist >= r - 1e-6, `Separation violated: ${dist} < ${r}`);
    }
  }
});

test('bridsonPoissonSample produces deterministic seeded reproducibility', () => {
  const runA = psl.bridsonPoissonSample(300, 200, 15, 25, { seed: 2026 });
  const runB = psl.bridsonPoissonSample(300, 200, 15, 25, { seed: 2026 });
  const runC = psl.bridsonPoissonSample(300, 200, 15, 25, { seed: 9999 });

  assert.deepEqual(runA.points, runB.points);
  assert.notDeepEqual(runA.points, runC.points);
});

test('generateWeightedStipples, computeRadialPowerSpectrum, and exportStippleSvg operate cleanly', () => {
  const stipples = psl.generateWeightedStipples(320, 240, 180, { seed: 77, relaxIterations: 2 });
  assert.equal(stipples.length, 180);

  const spectrum = psl.computeRadialPowerSpectrum(stipples, 320, 240, 12);
  assert.equal(spectrum.length, 12);
  assert.ok(spectrum.every((v) => typeof v === 'number' && v >= 0));

  const svg = psl.exportStippleSvg(stipples, 320, 240, 2.5);
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('<circle cx='));
  assert.ok(svg.endsWith('</svg>'));
});

test('Ensures zero Unicode emojis across all poisson-stipple-lab files', () => {
  const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/u;

  const filesToCheck = [
    'features/poisson-stipple-lab_pratikadamas/feature.js',
    'features/poisson-stipple-lab_pratikadamas/feature.css',
    'scripts/tests/test-poisson-stipple-lab.js'
  ];

  for (const relPath of filesToCheck) {
    const fullPath = path.join(__dirname, '../..', relPath);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Found forbidden Unicode emoji in ${relPath}`);
  }
});

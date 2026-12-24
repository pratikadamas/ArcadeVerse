'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  PRESETS,
  evaluateRadius,
  sampleCurve,
  computeMetrics
} = require('../assets/js/superformula-gielis.js');

test('Unit circle preset reproduces PI area and 2*PI perimeter', () => {
  const { points } = sampleCurve(PRESETS.circle, 720);
  const metrics = computeMetrics(points);
  assert.ok(Math.abs(metrics.area - Math.PI) < 1e-3);
  assert.ok(Math.abs(metrics.perimeter - 2 * Math.PI) < 1e-3);
  assert.ok(Math.abs(metrics.maxCurvature - 1) < 1e-2);
});

test('Starfish and botanical presets produce finite positive area, perimeter, and curvature', () => {
  for (const key of ['starfish', 'botanical', 'squircle']) {
    const { points } = sampleCurve(PRESETS[key], 360);
    const m = computeMetrics(points);
    assert.ok(Number.isFinite(m.area) && m.area > 0);
    assert.ok(Number.isFinite(m.perimeter) && m.perimeter > 0);
    assert.ok(Number.isFinite(m.minCurvature) && Number.isFinite(m.maxCurvature));
    assert.ok(m.maxCurvature >= m.minCurvature);
  }
});

test('Invalid parameters and singularities throw descriptive errors', () => {
  assert.throws(() => evaluateRadius(0, { m: 4, n1: 0, n2: 2, n3: 2, a: 1, b: 1 }));
  assert.throws(() => evaluateRadius(0, { m: 4, n1: 2, n2: 2, n3: 2, a: 0, b: 1 }));
  assert.throws(() => evaluateRadius(NaN, PRESETS.circle));
  assert.throws(() => computeMetrics([{ x: 0, y: 0 }]));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/superformula-gielis.js'),
    path.join(__dirname, '../assets/css/superformula-gielis.css'),
    path.join(__dirname, 'test-superformula-gielis.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

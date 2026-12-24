'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  cauchyIOR,
  refractRay,
  createTrianglePrism,
  tracePrismRay,
  isReducedMotionActive
} = require('../assets/js/vfx-prism-dispersion.js');

test('Cauchy IOR decreases monotonically with increasing wavelength (400nm..700nm)', () => {
  const nViolet = cauchyIOR(400);
  const nGreen = cauchyIOR(550);
  const nRed = cauchyIOR(700);
  assert.ok(nViolet > nGreen && nGreen > nRed);
});

test('Snell refraction handles Total Internal Reflection (TIR) cleanly', () => {
  // Grazing incidence from glass (n1=1.55) to air (n2=1.0)
  const res = refractRay({ x: 0.95, y: 0.31 }, { x: 0, y: -1 }, 1.55, 1.0);
  assert.equal(res.tir, true);
  assert.ok(Number.isFinite(res.dir.x) && Number.isFinite(res.dir.y));
});

test('Prism ray tracing produces finite non-NaN intersection points and disperses wavelengths', () => {
  const prism = createTrianglePrism(200, 130, 75, 0.2);
  const ptsRed = tracePrismRay({ x: 20, y: 120 }, { x: 1, y: 0.08 }, prism, 680, 6);
  const ptsViolet = tracePrismRay({ x: 20, y: 120 }, { x: 1, y: 0.08 }, prism, 410, 6);

  assert.ok(ptsRed.length >= 3);
  assert.ok(ptsViolet.length >= 3);
  for (const p of [...ptsRed, ...ptsViolet]) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  }
  const endRed = ptsRed[ptsRed.length - 1];
  const endViolet = ptsViolet[ptsViolet.length - 1];
  assert.notEqual(endRed.y, endViolet.y);
});

test('Reduced motion guard runs safely in headless Node', () => {
  assert.equal(isReducedMotionActive(), false);
});

test('Invalid wavelength throws descriptive error', () => {
  assert.throws(() => cauchyIOR(50));
  assert.throws(() => cauchyIOR(NaN));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/vfx-prism-dispersion.js'),
    path.join(__dirname, '../assets/css/vfx-prism-dispersion.css'),
    path.join(__dirname, 'test-vfx-prism-dispersion.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

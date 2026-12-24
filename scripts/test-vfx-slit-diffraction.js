'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  evaluateFraunhoferIntensity,
  sampleDiffractionPattern,
  isReducedMotionActive
} = require('../assets/js/vfx-slit-diffraction.js');

const DEFAULT_PARAMS = { slits: 4, slitWidth: 2.0, slitSpacing: 6.0, wavelength: 0.55 };

test('Principal maximum at theta=0 equals 1.0 and all intensities stay in [0, 1]', () => {
  assert.equal(evaluateFraunhoferIntensity(0, DEFAULT_PARAMS), 1);

  const pattern = sampleDiffractionPattern(DEFAULT_PARAMS, 201, Math.PI / 4);
  assert.equal(pattern.length, 201);
  for (const sample of pattern) {
    assert.ok(Number.isFinite(sample.intensity));
    assert.ok(sample.intensity >= 0 && sample.intensity <= 1);
  }
});

test('Reduced motion guard runs safely in headless Node', () => {
  assert.equal(isReducedMotionActive(), false);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => evaluateFraunhoferIntensity(NaN, DEFAULT_PARAMS));
  assert.throws(() => evaluateFraunhoferIntensity(0, { slits: 0, slitWidth: 1, slitSpacing: 2, wavelength: 0.5 }));
  assert.throws(() => evaluateFraunhoferIntensity(0, { slits: 2, slitWidth: -1, slitSpacing: 2, wavelength: 0.5 }));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/vfx-slit-diffraction.js'),
    path.join(__dirname, '../assets/css/vfx-slit-diffraction.css'),
    path.join(__dirname, 'test-vfx-slit-diffraction.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

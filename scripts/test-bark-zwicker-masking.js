'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  hzToBark,
  absoluteThresholdQuiet,
  computeMaskingCurve,
  isToneMasked
} = require('../assets/js/bark-zwicker-masking.js');

test('hzToBark increases monotonically across 20Hz..15500Hz', () => {
  let prev = -1;
  for (const f of [20, 100, 500, 1000, 3000, 8000, 15500]) {
    const z = hzToBark(f);
    assert.ok(z > prev && z <= 26);
    prev = z;
  }
});

test('Masking curve elevates threshold near masker and masks weak nearby probe tones', () => {
  const maskers = [{ freqHz: 1000, splDb: 80 }];
  const curve = computeMaskingCurve(maskers);
  assert.equal(curve.bands.length, 24);

  for (const b of curve.bands) {
    assert.ok(b.maskedDb >= b.quietDb - 1e-9);
  }

  const weakNearby = isToneMasked(maskers, 1100, 40);
  assert.equal(weakNearby.masked, true);

  const loudNearby = isToneMasked(maskers, 1100, 85);
  assert.equal(loudNearby.masked, false);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => hzToBark(0));
  assert.throws(() => absoluteThresholdQuiet(-100));
  assert.throws(() => computeMaskingCurve('not-an-array'));
  assert.throws(() => isToneMasked([], -50, 40));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/bark-zwicker-masking.js'),
    path.join(__dirname, '../assets/css/bark-zwicker-masking.css'),
    path.join(__dirname, 'test-bark-zwicker-masking.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

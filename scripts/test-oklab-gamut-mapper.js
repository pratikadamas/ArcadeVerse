'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  srgbToOklab,
  oklabToLinearSrgb,
  linearToSrgb,
  oklabToOklch,
  oklchToOklab,
  clipOklchToSrgb,
  interpolateOklch
} = require('../assets/js/oklab-gamut-mapper.js');

test('sRGB <-> Oklab <-> Oklch round-trip accuracy', () => {
  const samples = [
    { r: 1, g: 0, b: 0 },
    { r: 0.2, g: 0.65, b: 0.9 },
    { r: 0.5, g: 0.5, b: 0.5 },
    { r: 0, g: 1, b: 0.4 }
  ];

  for (const rgb of samples) {
    const lab = srgbToOklab(rgb);
    const lch = oklabToOklch(lab);
    const labBack = oklchToOklab(lch);
    const rgbBack = linearToSrgb(oklabToLinearSrgb(labBack));

    assert.ok(Math.abs(rgb.r - rgbBack.r) < 1e-6);
    assert.ok(Math.abs(rgb.g - rgbBack.g) < 1e-6);
    assert.ok(Math.abs(rgb.b - rgbBack.b) < 1e-6);
  }
});

test('Out-of-gamut Oklch colors clip cleanly into [0,1]^3 while preserving L and h', () => {
  const outOfGamut = { L: 0.72, C: 0.35, h: 142 };
  const clipped = clipOklchToSrgb(outOfGamut);

  assert.ok(clipped.r >= 0 && clipped.r <= 1);
  assert.ok(clipped.g >= 0 && clipped.g <= 1);
  assert.ok(clipped.b >= 0 && clipped.b <= 1);
  assert.ok(clipped.clippedC < outOfGamut.C);

  const roundTripLch = oklabToOklch(srgbToOklab(clipped));
  assert.ok(Math.abs(roundTripLch.L - outOfGamut.L) < 1e-3);
  assert.ok(Math.abs(roundTripLch.h - outOfGamut.h) < 0.5);
});

test('Oklch interpolation produces valid in-gamut endpoints and midpoint', () => {
  const c1 = { L: 0.6, C: 0.2, h: 350 };
  const c2 = { L: 0.8, C: 0.2, h: 20 };
  const mid = interpolateOklch(c1, c2, 0.5);

  assert.ok(Math.abs(mid.lch.L - 0.7) < 1e-9);
  assert.ok(mid.lch.h >= 0 && mid.lch.h < 360);
  assert.ok(mid.srgb.r >= 0 && mid.srgb.r <= 1);
  assert.ok(mid.srgb.g >= 0 && mid.srgb.g <= 1);
  assert.ok(mid.srgb.b >= 0 && mid.srgb.b <= 1);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => srgbToOklab(null));
  assert.throws(() => clipOklchToSrgb({ L: NaN, C: 0.1, h: 0 }));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/oklab-gamut-mapper.js'),
    path.join(__dirname, '../assets/css/oklab-gamut-mapper.css'),
    path.join(__dirname, 'test-oklab-gamut-mapper.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

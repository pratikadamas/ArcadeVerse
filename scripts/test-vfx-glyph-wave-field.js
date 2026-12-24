'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  isReducedMotionActive,
  computeGlyphTransforms
} = require('../assets/js/vfx-glyph-wave-field.js');

test('Glyph wave transforms stay within configured amplitude and angle bounds', () => {
  const transforms = computeGlyphTransforms('ARCADEVERSE', 1.25, {
    reducedMotion: false,
    amplitude: 12,
    maxAngle: 10,
    pointer: { x: 40, y: 0 },
    maxScatter: 15
  });

  assert.equal(transforms.length, 11);
  for (const t of transforms) {
    assert.ok(Math.abs(t.offsetX) <= 15 + 1e-9);
    assert.ok(Math.abs(t.offsetY) <= 27 + 1e-9);
    assert.ok(Math.abs(t.angleDeg) <= 10 + 1e-9);
  }
});

test('Reduced motion restores strict flat baseline alignment (offset=0, angle=0)', () => {
  const transforms = computeGlyphTransforms('HELLO', 2.5, {
    reducedMotion: true,
    amplitude: 20,
    maxAngle: 15,
    pointer: { x: 10, y: 0 }
  });

  for (const t of transforms) {
    assert.equal(t.offsetX, 0);
    assert.equal(t.offsetY, 0);
    assert.equal(t.angleDeg, 0);
  }
});

test('Reduced motion guard runs safely in headless Node', () => {
  assert.equal(isReducedMotionActive(), false);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => computeGlyphTransforms(123, 0));
  assert.throws(() => computeGlyphTransforms('ABC', NaN));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/vfx-glyph-wave-field.js'),
    path.join(__dirname, '../assets/css/vfx-glyph-wave-field.css'),
    path.join(__dirname, 'test-vfx-glyph-wave-field.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

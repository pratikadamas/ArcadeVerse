'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  parseColor,
  relativeLuminance,
  contrastRatio,
  evaluateContrast,
  suggestCompliantColor
} = require('./feature.js');

test('parseColor supports 3-digit hex, 6-digit hex, rgb(), and rgba()', () => {
  assert.deepEqual(parseColor('#fff'), { r: 255, g: 255, b: 255 });
  assert.deepEqual(parseColor('#0f172a'), { r: 15, g: 23, b: 42 });
  assert.deepEqual(parseColor('rgb(16, 185, 129)'), { r: 16, g: 185, b: 129 });
  assert.deepEqual(parseColor('rgba(239, 68, 68, 0.5)'), { r: 239, g: 68, b: 68 });
});

test('relativeLuminance and contrastRatio match WCAG 2.1 benchmarks', () => {
  assert.equal(relativeLuminance('#000000'), 0);
  assert.equal(relativeLuminance('#ffffff'), 1);
  assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 1e-9);

  const ev = evaluateContrast('#ffffff', '#0f172a');
  assert.equal(ev.aaNormal, true);
  assert.equal(ev.aaaNormal, true);
});

test('suggestCompliantColor adjusts failing foreground to meet >= 4.5:1', () => {
  const failingFg = '#475569';
  const bg = '#0f172a';
  assert.equal(evaluateContrast(failingFg, bg).aaNormal, false);

  const fixed = suggestCompliantColor(failingFg, bg, 4.5);
  assert.ok(contrastRatio(fixed, bg) >= 4.5);
});

test('Repeated evaluations do not leak or throw on valid inputs', () => {
  for (let i = 0; i < 40; i++) {
    const ratio = contrastRatio('#e2e8f0', '#0f172a');
    assert.ok(ratio > 10);
  }
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => parseColor('not-a-color'));
  assert.throws(() => contrastRatio('#fff', null));
});

test('Feature files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, 'feature.json'),
    path.join(__dirname, 'feature.js'),
    path.join(__dirname, 'feature.css'),
    path.join(__dirname, 'test.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

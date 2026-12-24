'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  evaluatePrincipalStressDiff,
  stressToIsochromaticRgb,
  isReducedMotionActive
} = require('../assets/js/vfx-photoelastic-stress.js');

test('Minimum-radius clamping prevents singularity spikes at load contact points', () => {
  const loads = [{ x: 100, y: 20, force: 120 }];
  const atContact = evaluatePrincipalStressDiff(100, 20, loads, 10);
  assert.ok(Number.isFinite(atContact) && atContact >= 0);

  const farAway = evaluatePrincipalStressDiff(100, 150, loads, 10);
  assert.ok(Number.isFinite(farAway) && farAway > 0);
});

test('Isochromatic RGB mapping produces valid [0..255] channels', () => {
  for (const s of [0, 0.05, 0.25, 1.5]) {
    const rgb = stressToIsochromaticRgb(s, 18);
    assert.equal(rgb.length, 3);
    assert.ok(rgb.every((c) => Number.isInteger(c) && c >= 0 && c <= 255));
  }
});

test('Reduced motion guard runs safely in headless Node', () => {
  assert.equal(isReducedMotionActive(), false);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => evaluatePrincipalStressDiff(NaN, 0, [{ x: 0, y: 0, force: 10 }]));
  assert.throws(() => evaluatePrincipalStressDiff(0, 0, []));
  assert.throws(() => stressToIsochromaticRgb(-1, 18));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/vfx-photoelastic-stress.js'),
    path.join(__dirname, '../assets/css/vfx-photoelastic-stress.css'),
    path.join(__dirname, 'test-vfx-photoelastic-stress.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

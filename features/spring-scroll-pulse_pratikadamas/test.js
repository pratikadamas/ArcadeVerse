'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  isReducedMotionActive,
  computeTargetOffset,
  generateSpringTrajectory
} = require('./feature.js');

test('computeTargetOffset accounts for headerOffset and clamps at 0', () => {
  assert.equal(computeTargetOffset(500, 100, 64), 536);
  assert.equal(computeTargetOffset(20, 0, 64), 0);
});

test('Critically damped spring trajectory converges smoothly to targetY', () => {
  const frames = generateSpringTrajectory(0, 800, { omega: 12, dt: 1 / 60, maxSteps: 240 });
  assert.ok(frames.length > 5);
  const last = frames[frames.length - 1];
  assert.equal(last.y, 800);
  assert.equal(last.v, 0);
});

test('Reduced motion guard runs safely in headless Node', () => {
  assert.equal(isReducedMotionActive(), false);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => computeTargetOffset(NaN, 0, 64));
  assert.throws(() => generateSpringTrajectory(0, Infinity));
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

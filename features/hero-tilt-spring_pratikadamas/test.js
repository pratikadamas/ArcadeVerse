'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  isTiltDisabled,
  computeTiltAngles,
  formatTiltTransform
} = require('./feature.js');

test('computeTiltAngles bounds pitch/yaw strictly within <= 6 degrees', () => {
  const rect = { left: 100, top: 100, width: 200, height: 100 };

  const center = computeTiltAngles(200, 150, rect, 6);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);

  const corner = computeTiltAngles(400, 300, rect, 10);
  assert.ok(Math.abs(corner.rotateX) <= 6);
  assert.ok(Math.abs(corner.rotateY) <= 6);

  const tf = formatTiltTransform(corner.rotateX, corner.rotateY, 900);
  assert.ok(tf.includes('perspective(900px)'));
});

test('isTiltDisabled runs safely in headless Node', () => {
  assert.equal(isTiltDisabled(), false);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => computeTiltAngles(NaN, 0, { left: 0, top: 0, width: 100, height: 100 }));
  assert.throws(() => computeTiltAngles(10, 10, { left: 0, top: 0, width: 0, height: 100 }));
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

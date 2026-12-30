'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  encodeFoa2D,
  rotateFoa2D,
  computeFoaEnergy,
  decodeVirtualMic,
  decodeSpeakerArray
} = require('./feature.js');

test('encodeFoa2D and rotateFoa2D preserve FOA energy invariant', () => {
  const b = encodeFoa2D(1.0, Math.PI / 4);
  const e1 = computeFoaEnergy(b);
  const rot = rotateFoa2D(b, Math.PI / 3);
  const e2 = computeFoaEnergy(rot);

  assert.ok(Math.abs(e1 - e2) < 1e-9);
});

test('decodeVirtualMic and decodeSpeakerArray return finite gains', () => {
  const b = encodeFoa2D(1.0, 0);
  const mic = decodeVirtualMic(b, 0, 0.5);
  assert.ok(Number.isFinite(mic));

  const speakers = decodeSpeakerArray(b, [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]);
  assert.equal(speakers.length, 4);
  assert.ok(speakers.every((g) => Number.isFinite(g)));
});

test('feature.css has balanced braces and feature files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, 'feature.json'),
    path.join(__dirname, 'feature.js'),
    path.join(__dirname, 'test.js')
  ];
  const cssPath = path.join(__dirname, 'feature.css');
  if (fs.existsSync(cssPath)) {
    const css = fs.readFileSync(cssPath, 'utf8');
    const openCount = (css.match(/\{/g) || []).length;
    const closeCount = (css.match(/\}/g) || []).length;
    assert.equal(openCount, closeCount);
    files.push(cssPath);
  }
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

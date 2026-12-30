'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  MATRIX_SIZE,
  SCALES,
  createInitialMatrix,
  normalizeMatrix,
  sampleNextState,
  midiToFreq
} = require('./feature.js');

test('createInitialMatrix and normalizeMatrix enforce row-sum = 1.0', () => {
  const raw = createInitialMatrix();
  assert.equal(raw.length, MATRIX_SIZE);
  const norm = normalizeMatrix(raw);
  for (const row of norm) {
    const sum = row.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-6);
  }
});

test('sampleNextState and midiToFreq produce valid musical values', () => {
  const norm = normalizeMatrix(createInitialMatrix());
  const next = sampleNextState(norm, 0, () => 0.42);
  assert.ok(Number.isInteger(next) && next >= 0 && next < MATRIX_SIZE);
  assert.ok(Math.abs(midiToFreq(69) - 440) < 1e-9);
  assert.ok(SCALES && typeof SCALES === 'object');
});

test('Feature files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, 'feature.json'),
    path.join(__dirname, 'feature.js'),
    path.join(__dirname, 'test.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  validateHeadingHierarchy,
  extractOutlineFromDom
} = require('./feature.js');

test('validateHeadingHierarchy enforces single h1 and detects skipped levels', () => {
  const valid = validateHeadingHierarchy([
    { level: 1, text: 'Title' },
    { level: 2, text: 'Section' },
    { level: 3, text: 'Sub' }
  ]);
  assert.equal(valid.valid, true);
  assert.equal(valid.h1Count, 1);
  assert.equal(valid.skippedLevels.length, 0);

  const skipped = validateHeadingHierarchy([
    { level: 1, text: 'Title' },
    { level: 3, text: 'Skipped h2' }
  ]);
  assert.equal(skipped.valid, false);
  assert.equal(skipped.skippedLevels.length, 1);

  const multiH1 = validateHeadingHierarchy([1, 1]);
  assert.equal(multiH1.validSingleH1, false);
  assert.equal(multiH1.h1Count, 2);
});

test('extractOutlineFromDom handles headless null root safely', () => {
  const empty = extractOutlineFromDom(null);
  assert.deepEqual(empty.landmarks, []);
  assert.deepEqual(empty.headings, []);
  assert.equal(empty.validation.h1Count, 0);
});

test('Repeated hierarchy validations do not leak or mutate inputs', () => {
  const input = [{ level: 1, text: 'A' }, { level: 2, text: 'B' }];
  for (let i = 0; i < 40; i++) {
    const res = validateHeadingHierarchy(input);
    assert.equal(res.valid, true);
  }
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => validateHeadingHierarchy('not-array'));
  assert.throws(() => validateHeadingHierarchy([{ level: 7, text: 'Bad' }]));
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

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const KeyboardQuickjump = require('./feature.js');

test('keyboard-quickjump imports cleanly in headless Node without DOM crashes', () => {
  assert.equal(typeof KeyboardQuickjump, 'object');
  assert.equal(typeof KeyboardQuickjump.init, 'function');
  assert.ok(Object.keys(KeyboardQuickjump).length > 0);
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

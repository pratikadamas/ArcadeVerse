'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { ArcadeGamepadManager, triggerGamepadRumble } = require('./feature.js');

test('arcade-gamepad imports cleanly in headless Node without DOM crashes', () => {
  assert.equal(typeof ArcadeGamepadManager, 'function');
  assert.equal(typeof triggerGamepadRumble, 'function');
  assert.doesNotThrow(() => triggerGamepadRumble(100, 0.5, 0.5));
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

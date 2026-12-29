'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const A11yEngine = require('../../assets/js/a11y-engine.js');

test('a11y-engine.js imports cleanly in headless Node without DOM crashes', () => {
  assert.equal(typeof A11yEngine, 'object');
  assert.equal(typeof A11yEngine.init, 'function');
});

test('a11y-engine.js survives blocked localStorage throwing SecurityError', () => {
  const prevStorage = global.localStorage;
  Object.defineProperty(global, 'localStorage', {
    configurable: true,
    get: () => { throw new Error('SecurityError: storage blocked'); }
  });
  try {
    assert.doesNotThrow(() => {
      if (typeof A11yEngine.loadState === 'function') A11yEngine.loadState();
    });
  } finally {
    Object.defineProperty(global, 'localStorage', {
      configurable: true,
      value: prevStorage
    });
  }
});

test('a11y-engine.js and test-a11y-engine.js contain zero Unicode emojis', () => {
  const emojiRegex = /\p{Extended_Pictographic}/u;
  const src = fs.readFileSync(path.join(__dirname, '../../assets/js/a11y-engine.js'), 'utf8');
  assert.equal(emojiRegex.test(src), false);
  assert.equal(emojiRegex.test(fs.readFileSync(__filename, 'utf8')), false);
});

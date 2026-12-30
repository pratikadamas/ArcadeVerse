'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Marathon = require('./feature.js');

test('arcade-marathon-mode imports cleanly in headless Node and exports constants', () => {
  assert.equal(typeof Marathon.MarathonEngine, 'function');
  assert.equal(typeof Marathon.start, 'function');
  assert.equal(typeof Marathon.stop, 'function');
  assert.equal(typeof Marathon.getLedger, 'function');
  assert.ok(Array.isArray(Marathon.BADGE_MILESTONES));
  assert.ok(Marathon.INITIAL_LIVES > 0);
  assert.ok(Marathon.STAGE_DURATION > 0);
});

test('MarathonEngine survives blocked localStorage throwing SecurityError', () => {
  const prevStorage = global.localStorage;
  Object.defineProperty(global, 'localStorage', {
    configurable: true,
    get: () => { throw new Error('SecurityError: storage blocked'); }
  });
  try {
    assert.doesNotThrow(() => {
      const ledger = Marathon.getLedger();
      assert.ok(ledger && typeof ledger === 'object');
    });
  } finally {
    Object.defineProperty(global, 'localStorage', {
      configurable: true,
      value: prevStorage
    });
  }
});

test('feature.css has balanced braces and feature files contain zero Unicode emojis', () => {
  const css = fs.readFileSync(path.join(__dirname, 'feature.css'), 'utf8');
  const openCount = (css.match(/\{/g) || []).length;
  const closeCount = (css.match(/\}/g) || []).length;
  assert.equal(openCount, closeCount);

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

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  loadPreference,
  savePreference,
  resetPreference,
  createModalityTracker,
  applyFocusGuardClasses
} = require('./feature.js');

test('createModalityTracker switches between keyboard and pointer without modifier flicker', () => {
  const tracker = createModalityTracker('pointer');
  assert.equal(tracker.getModality(), 'pointer');

  assert.equal(tracker.onKeyDown('Shift'), 'pointer');
  assert.equal(tracker.onKeyDown('Tab'), 'keyboard');
  assert.equal(tracker.onPointerDown(), 'pointer');
  assert.equal(tracker.onKeyDown('Enter'), 'keyboard');
});

test('Preference persistence and reset work with custom storage', () => {
  const map = new Map();
  const mockStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k)
  };

  assert.equal(loadPreference(mockStorage), true);
  savePreference(false, mockStorage);
  assert.equal(loadPreference(mockStorage), false);
  resetPreference(mockStorage);
  assert.equal(loadPreference(mockStorage), true);
});

test('applyFocusGuardClasses toggles classes cleanly across repeated cycles', () => {
  const classes = new Set();
  const mockRoot = {
    classList: {
      toggle: (cls, force) => {
        if (force) classes.add(cls);
        else classes.delete(cls);
      }
    }
  };

  for (let i = 0; i < 30; i++) {
    applyFocusGuardClasses(mockRoot, true, 'keyboard');
    assert.equal(classes.has('a11y-focus-guard'), true);
    assert.equal(classes.has('a11y-keyboard-modality'), true);

    applyFocusGuardClasses(mockRoot, false, 'pointer');
    assert.equal(classes.size, 0);
  }
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => savePreference('yes'));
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

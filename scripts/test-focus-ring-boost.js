const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const frb = require('../assets/js/focus-ring-boost.js');

test('preference storage recovery and class toggling', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  };
  const classes = new Set();
  const mockRoot = {
    classList: {
      toggle: (cls, force) => (force ? classes.add(cls) : classes.delete(cls)),
      remove: (cls) => classes.delete(cls)
    }
  };

  const ctrl = frb.createFocusBoostController({
    storage: mockStorage,
    rootEl: mockRoot,
    document: null
  });

  assert.equal(ctrl.isEnabled(), false);
  assert.equal(classes.has(frb.BOOST_CLASS), false);

  ctrl.toggle();
  assert.equal(ctrl.isEnabled(), true);
  assert.equal(classes.has(frb.BOOST_CLASS), true);
  assert.equal(store[frb.STORAGE_KEY], 'true');

  // Reload recovery
  const ctrl2 = frb.createFocusBoostController({
    storage: mockStorage,
    rootEl: mockRoot,
    document: null
  });
  assert.equal(ctrl2.isEnabled(), true);
  assert.equal(classes.has(frb.BOOST_CLASS), true);
});

test('try/catch safety when localStorage throws', () => {
  const throwingStorage = {
    getItem: () => { throw new Error('SecurityError'); },
    setItem: () => { throw new Error('QuotaExceededError'); }
  };
  const ctrl = frb.createFocusBoostController({
    storage: throwingStorage,
    rootEl: null,
    document: null
  });
  assert.equal(ctrl.isEnabled(), false);
  assert.equal(ctrl.toggle(), true);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/focus-ring-boost.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/focus-ring-boost.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

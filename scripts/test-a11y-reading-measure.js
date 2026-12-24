const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const arm = require('../assets/js/a11y-reading-measure.js');

test('default off vs enabled state persistence and class toggling', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  };
  const classes = new Set();
  const mockRoot = {
    classList: {
      toggle: (c, force) => (force ? classes.add(c) : classes.delete(c)),
      remove: (c) => classes.delete(c)
    }
  };

  const ctrl = arm.createReadingMeasureController({
    storage: mockStorage,
    rootEl: mockRoot,
    document: null
  });

  assert.equal(ctrl.isEnabled(), false);
  assert.equal(classes.has(arm.MEASURE_CLASS), false);

  ctrl.toggle();
  assert.equal(ctrl.isEnabled(), true);
  assert.equal(classes.has(arm.MEASURE_CLASS), true);
  assert.equal(store[arm.STORAGE_KEY], 'true');

  // Reload recovery
  const ctrl2 = arm.createReadingMeasureController({
    storage: mockStorage,
    rootEl: mockRoot,
    document: null
  });
  assert.equal(ctrl2.isEnabled(), true);
  assert.equal(classes.has(arm.MEASURE_CLASS), true);
});

test('safe multi-page init without target DOM crashes', () => {
  const ctrl = arm.createReadingMeasureController({
    storage: null,
    rootEl: null,
    document: null
  });
  assert.equal(ctrl.isEnabled(), false);
  assert.equal(ctrl.toggle(), true);
  ctrl.destroy();
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/a11y-reading-measure.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/a11y-reading-measure.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

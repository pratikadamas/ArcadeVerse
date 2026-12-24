const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const afa = require('../assets/js/a11y-freeze-ambient.js');

test('reduced-motion inheritance, explicit override precedence, and pause hook notifications', () => {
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
  const mockWinReduce = {
    matchMedia: () => ({ matches: true })
  };

  // Inherits prefers-reduced-motion: reduce -> frozen = true
  const ctrl = afa.createFreezeAmbientController({
    storage: mockStorage,
    window: mockWinReduce,
    rootEl: mockRoot,
    document: null
  });
  assert.equal(ctrl.isFrozen(), true);
  assert.equal(ctrl.shouldAnimateAmbient(), false);
  assert.equal(classes.has(afa.FREEZE_CLASS), true);

  let lastEvent = null;
  const unsub = ctrl.subscribe((ev) => { lastEvent = ev; });

  // Explicit override to false
  ctrl.setFrozen(false);
  assert.equal(ctrl.shouldAnimateAmbient(), true);
  assert.equal(store[afa.STORAGE_KEY], 'false');
  assert.deepEqual(lastEvent, { frozen: false, shouldAnimate: true });
  assert.equal(classes.has(afa.FREEZE_CLASS), false);

  // Reload honors explicit 'false' despite prefers-reduced-motion: reduce
  const ctrl2 = afa.createFreezeAmbientController({
    storage: mockStorage,
    window: mockWinReduce,
    rootEl: mockRoot,
    document: null
  });
  assert.equal(ctrl2.isFrozen(), false);
  assert.equal(ctrl2.shouldAnimateAmbient(), true);

  unsub();
  ctrl.destroy();
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/a11y-freeze-ambient.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/a11y-freeze-ambient.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lhf = require('../../assets/standalone/js/left-handed-touch-flip.js');

test('persistent toggle state transitions and CSS class synchronization', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  };
  const classes = new Set();
  const mockTarget = {
    classList: {
      toggle: (c, force) => (force ? classes.add(c) : classes.delete(c)),
      remove: (c) => classes.delete(c)
    }
  };

  const ctrl = lhf.createLeftHandedFlipController({
    storage: mockStorage,
    targetEl: mockTarget,
    document: null
  });

  assert.equal(ctrl.isLeftHanded(), false);
  assert.equal(classes.has(lhf.FLIP_CLASS), false);

  ctrl.toggle();
  assert.equal(ctrl.isLeftHanded(), true);
  assert.equal(classes.has(lhf.FLIP_CLASS), true);
  assert.equal(store[lhf.STORAGE_KEY], 'true');

  // Reload recovery
  const ctrl2 = lhf.createLeftHandedFlipController({
    storage: mockStorage,
    targetEl: mockTarget,
    document: null
  });
  assert.equal(ctrl2.isLeftHanded(), true);
  assert.equal(classes.has(lhf.FLIP_CLASS), true);

  ctrl2.destroy();
  assert.equal(classes.has(lhf.FLIP_CLASS), false);
});

test('clean storage recovery guards when localStorage throws', () => {
  const throwingStorage = {
    getItem: () => { throw new Error('SecurityError'); },
    setItem: () => { throw new Error('QuotaExceededError'); }
  };
  const ctrl = lhf.createLeftHandedFlipController({
    storage: throwingStorage,
    targetEl: null,
    document: null
  });
  assert.equal(ctrl.isLeftHanded(), false);
  assert.equal(ctrl.toggle(), true);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/left-handed-touch-flip.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../features/left-handed-touch-flip_pratikadamas/feature.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

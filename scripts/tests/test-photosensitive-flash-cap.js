const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const pfc = require('../../assets/standalone/js/photosensitive-flash-cap.js');

test('frame delta amplitude clamping (<= maxPx)', () => {
  assert.equal(pfc.clampShakeAmplitude(12, 2, true), 2);
  assert.equal(pfc.clampShakeAmplitude(-15, 2, true), -2);
  assert.equal(pfc.clampShakeAmplitude(1.5, 2, true), 1.5);
  assert.equal(pfc.clampShakeAmplitude(12, 2, false), 12);
});

test('persistent toggle persistence and prefers-reduced-motion fallback', () => {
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

  // No saved value -> falls back to prefers-reduced-motion: reduce (true)
  const ctrl = pfc.createFlashCapController({
    storage: mockStorage,
    window: mockWinReduce,
    rootEl: mockRoot,
    document: null
  });
  assert.equal(ctrl.isEnabled(), true);
  assert.equal(classes.has(pfc.CAP_CLASS), true);

  // Toggle off and persist
  ctrl.toggle();
  assert.equal(ctrl.isEnabled(), false);
  assert.equal(store[pfc.STORAGE_KEY], 'false');
  assert.equal(classes.has(pfc.CAP_CLASS), false);

  // Reloading honors explicit saved 'false' even if prefers-reduced-motion is true
  const ctrl2 = pfc.createFlashCapController({
    storage: mockStorage,
    window: mockWinReduce,
    rootEl: mockRoot,
    document: null
  });
  assert.equal(ctrl2.isEnabled(), false);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/photosensitive-flash-cap.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../features/photosensitive-flash-cap_pratikadamas/feature.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

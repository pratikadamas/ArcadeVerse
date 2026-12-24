const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const fcs = require('../assets/js/a11y-forced-colors-sync.js');

test('media query mock listener sync, preview persistence, and class cleanup', () => {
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
  let mqlListener = null;
  const mockWin = {
    matchMedia: () => ({
      matches: false,
      addEventListener: (_ev, fn) => { mqlListener = fn; },
      removeEventListener: () => { mqlListener = null; }
    })
  };

  const ctrl = fcs.createForcedColorsSync({
    window: mockWin,
    storage: mockStorage,
    rootEl: mockRoot,
    document: null
  });

  assert.equal(ctrl.isActive(), false);
  assert.equal(classes.has(fcs.ACTIVE_CLASS), false);

  // OS switches to forced-colors: active
  mqlListener({ matches: true });
  assert.equal(ctrl.isActive(), true);
  assert.equal(classes.has(fcs.ACTIVE_CLASS), true);

  // OS switches back, then preview toggle enabled
  mqlListener({ matches: false });
  assert.equal(ctrl.isActive(), false);

  ctrl.togglePreview();
  assert.equal(ctrl.isPreview(), true);
  assert.equal(store[fcs.STORAGE_KEY], 'true');
  assert.equal(classes.has(fcs.ACTIVE_CLASS), true);

  // Clean class & listener cleanup on destroy
  ctrl.destroy();
  assert.equal(classes.has(fcs.ACTIVE_CLASS), false);
  assert.equal(mqlListener, null);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/a11y-forced-colors-sync.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/a11y-forced-colors-sync.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const gmt = require('../assets/js/global-mute-toggle.js');

test('localStorage boolean string serialization and state toggling', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  };

  let lastChanged = null;
  const ctrl = gmt.createMuteController({
    storage: mockStorage,
    window: null,
    document: null,
    onChange: (m) => { lastChanged = m; }
  });

  assert.equal(ctrl.isMuted(), false);
  ctrl.toggle();
  assert.equal(ctrl.isMuted(), true);
  assert.equal(store[gmt.STORAGE_KEY], 'true');
  assert.equal(lastChanged, true);

  // Simulate reload with same storage
  const ctrlReloaded = gmt.createMuteController({
    storage: mockStorage,
    window: null,
    document: null
  });
  assert.equal(ctrlReloaded.isMuted(), true);

  ctrlReloaded.toggle();
  assert.equal(ctrlReloaded.isMuted(), false);
  assert.equal(store[gmt.STORAGE_KEY], 'false');
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/global-mute-toggle.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/global-mute-toggle.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mbs = require('../../assets/standalone/js/mute-banner-sync.js');

test('threshold gating (muted === true || volume <= 0) and ARIA formatting', () => {
  assert.equal(mbs.shouldShowMuteReminder({ muted: false, volume: 0.8 }), false);
  assert.equal(mbs.shouldShowMuteReminder({ muted: true, volume: 0.8 }), true);
  assert.equal(mbs.shouldShowMuteReminder({ muted: false, volume: 0 }), true);
  assert.equal(mbs.shouldShowMuteReminder({ muted: false, volume: -0.1 }), true);

  assert.equal(mbs.formatAriaStatus({ muted: true, volume: 0.5 }), 'Audio muted');
  assert.equal(mbs.formatAriaStatus({ muted: false, volume: 0 }), 'Volume set to 0%');
  assert.equal(mbs.formatAriaStatus({ muted: false, volume: 0.5 }), 'Audio active');
});

test('state flip listener consistency and cleanup', () => {
  const listeners = {};
  const mockWin = {
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    removeEventListener: (ev) => { delete listeners[ev]; }
  };
  let last = null;
  const sync = mbs.createMuteBannerSync({
    window: mockWin,
    document: null,
    storage: null,
    onChange: (s) => { last = s; }
  });

  assert.equal(sync.getState().visible, false);
  listeners['av:mute-changed']({ detail: { muted: true } });
  assert.equal(last.visible, true);
  assert.equal(last.statusText, 'Audio muted');

  listeners.storage({ key: mbs.STORAGE_KEY, newValue: 'false' });
  assert.equal(last.visible, false);
  assert.equal(last.statusText, 'Audio active');

  sync.destroy();
  assert.equal(listeners['av:mute-changed'], undefined);
  assert.equal(listeners.storage, undefined);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/mute-banner-sync.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/css/mute-banner-sync.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

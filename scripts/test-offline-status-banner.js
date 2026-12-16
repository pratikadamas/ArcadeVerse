const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const osb = require('../assets/js/offline-status-banner.js');

test('state transitions and auto-dismiss timer cleanup', () => {
  const listeners = {};
  const cleared = [];
  let scheduledFn = null;
  let nextId = 1;

  const mockWin = {
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    removeEventListener: (ev) => { delete listeners[ev]; }
  };

  const ctrl = osb.createBannerController({
    window: mockWin,
    document: null,
    setTimeout: (fn) => { scheduledFn = fn; return nextId++; },
    clearTimeout: (id) => { cleared.push(id); },
    autoDismissMs: 3000
  });

  // Trigger offline
  listeners.offline();
  assert.deepEqual(ctrl.getState(), { state: 'offline', visible: true, hasTimer: false });

  // Trigger online -> schedules auto-dismiss timer
  listeners.online();
  assert.deepEqual(ctrl.getState(), { state: 'online', visible: true, hasTimer: true });

  // Trigger offline again -> clears previous online timer
  listeners.offline();
  assert.deepEqual(cleared, [1]);
  assert.deepEqual(ctrl.getState(), { state: 'offline', visible: true, hasTimer: false });

  // Trigger online and let timer fire
  listeners.online();
  assert.equal(ctrl.getState().hasTimer, true);
  scheduledFn();
  assert.deepEqual(ctrl.getState(), { state: 'online', visible: false, hasTimer: false });

  ctrl.destroy();
  assert.equal(listeners.online, undefined);
  assert.equal(listeners.offline, undefined);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/offline-status-banner.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/offline-status-banner.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

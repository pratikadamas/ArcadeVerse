const test = require('node:test');
const assert = require('node:assert/strict');
const blurPause = require('../assets/js/modal-tab-blur-pause.js');

test('nextPauseState handles visible, hidden, modal-open, and dismissed states', () => {
  assert.equal(blurPause.nextPauseState(false, 'hidden', false), false);
  assert.equal(blurPause.nextPauseState(true, 'hidden', false), true);
  assert.equal(blurPause.nextPauseState(true, 'visible', true), true);
  assert.equal(blurPause.nextPauseState(false, 'visible', true), false);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { formatHints, createPauseVeil } = require('../assets/js/pause-banner-veil.js');

test('Pause veil toggles pause/resume state cleanly and formats hints', () => {
  const hints = formatHints([]);
  assert.equal(hints.length, 3);

  let focused = false;
  const stageStub = { focus: () => { focused = true; }, style: {} };
  let resumed = 0;
  const veil = createPauseVeil(stageStub, { onResume: () => { resumed++; } });

  assert.equal(veil.isPaused(), false);
  assert.equal(veil.pause(), true);
  assert.equal(veil.isPaused(), true);
  assert.equal(veil.pause(), false);
  assert.equal(veil.resume(), true);
  assert.equal(veil.isPaused(), false);
  assert.equal(focused, true);
  assert.equal(resumed, 1);
  veil.destroy();
});

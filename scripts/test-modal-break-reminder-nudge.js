const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeIntervalMinutes, advanceTimerMs } = require('../assets/js/modal-break-reminder-nudge.js');

test('sanitizeIntervalMinutes accepts only Off/15/30/45', () => {
  assert.equal(sanitizeIntervalMinutes(15), 15);
  assert.equal(sanitizeIntervalMinutes(30), 30);
  assert.equal(sanitizeIntervalMinutes(99), 0);
});

test('advanceTimerMs pauses when tab is hidden and triggers at interval', () => {
  const paused = advanceTimerMs(899000, 2000, 15, true);
  assert.equal(paused.shouldTrigger, false);
  assert.equal(paused.elapsedMs, 899000);

  const triggered = advanceTimerMs(899000, 2000, 15, false);
  assert.equal(triggered.shouldTrigger, true);
  assert.equal(triggered.elapsedMs, 0);
});

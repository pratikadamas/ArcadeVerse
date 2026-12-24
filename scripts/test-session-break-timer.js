'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  formatDuration,
  createBreakTimer
} = require('../assets/js/session-break-timer.js');

test('Timestamp-delta timer tracks start, pause, resume, and break_due deterministically', () => {
  let now = 1000;
  let breakCalls = 0;
  const timer = createBreakTimer({
    durationMs: 60000,
    nowFn: () => now,
    onBreakDue: () => { breakCalls += 1; }
  });

  assert.equal(timer.getSnapshot().state, 'idle');
  timer.start();

  now += 25000;
  assert.equal(timer.getSnapshot().elapsedMs, 25000);
  assert.equal(timer.getSnapshot().remainingMs, 35000);

  timer.pause();
  now += 15000; // Time passes while paused
  assert.equal(timer.getSnapshot().elapsedMs, 25000);

  timer.resume();
  now += 40000; // Exceeds 60s total
  const snap = timer.getSnapshot();
  assert.equal(snap.state, 'break_due');
  assert.equal(snap.elapsedMs, 60000);
  assert.equal(snap.remainingMs, 0);
  assert.equal(breakCalls, 1);

  timer.reset();
  assert.equal(timer.getSnapshot().state, 'idle');
  assert.equal(timer.getSnapshot().remainingMs, 60000);
});

test('formatDuration formats MM:SS cleanly', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(65000), '01:05');
});

test('Invalid reset duration throws descriptive error', () => {
  const timer = createBreakTimer();
  assert.throws(() => timer.reset(-100));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/session-break-timer.js'),
    path.join(__dirname, '../assets/css/session-break-timer.css'),
    path.join(__dirname, 'test-session-break-timer.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

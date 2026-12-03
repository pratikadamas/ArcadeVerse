/**
 * test-pingpong-tape-delay.js
 * Unit tests for Multi-Tap Ping-Pong Stereo Delay Matrix & Tape Wow-Flutter Workbench.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  PingPongTapeDelay,
  TapTempoTracker,
  bpmToMilliseconds,
  clampFeedback,
  MAX_SAFE_FEEDBACK
} = require('../assets/js/pingpong-tape-delay.js');

test('BPM-to-millisecond subdivision math accuracy', () => {
  // 120 BPM: 1 quarter beat = 60 / 120 = 0.5s = 500ms
  // Quarter note (1/4): 500ms
  assert.strictEqual(bpmToMilliseconds(120, '1/4'), 500);

  // Dotted 1/8 note: 500 * 0.75 = 375ms (exact issue requirement!)
  assert.strictEqual(bpmToMilliseconds(120, 'dotted_1/8'), 375);

  // 1/16 note: 500 * 0.25 = 125ms
  assert.strictEqual(bpmToMilliseconds(120, '1/16'), 125);

  // 1/8 triplet: 500 * (1/3) ~ 166.666ms
  const triplet = bpmToMilliseconds(120, '1/8_triplet');
  assert.ok(Math.abs(triplet - 166.666) < 0.01);

  // 150 BPM: 1 beat = 400ms. Dotted 1/8 = 300ms
  assert.strictEqual(bpmToMilliseconds(150, 'dotted_1/8'), 300);
});

test('Feedback runaway safety clamp <= 0.92', () => {
  assert.strictEqual(MAX_SAFE_FEEDBACK, 0.92);

  // Values exceeding 0.92 must clamp to 0.92
  assert.strictEqual(clampFeedback(0.99), 0.92);
  assert.strictEqual(clampFeedback(1.0), 0.92);
  assert.strictEqual(clampFeedback(1.5), 0.92);

  // Negative values clamp to 0
  assert.strictEqual(clampFeedback(-0.2), 0.0);

  // Safe values preserved
  assert.strictEqual(clampFeedback(0.65), 0.65);

  const delay = new PingPongTapeDelay({ feedback: 0.98 });
  assert.strictEqual(delay.feedback, 0.92);
  delay.setFeedback(1.2);
  assert.strictEqual(delay.feedback, 0.92);
});

test('Tap Tempo rolling average calculations', () => {
  const tracker = new TapTempoTracker(4);
  assert.strictEqual(tracker.getBPM(), null);

  // Tap 1 at t = 1000
  tracker.tap(1000);
  assert.strictEqual(tracker.getBPM(), null);

  // Tap 2 at t = 1500 (delta = 500ms -> 120 BPM)
  const bpm2 = tracker.tap(1500);
  assert.strictEqual(bpm2, 120);

  // Tap 3 at t = 2000 (delta = 500ms)
  const bpm3 = tracker.tap(2000);
  assert.strictEqual(bpm3, 120);

  // Tap 4 at t = 2500 (delta = 500ms)
  const bpm4 = tracker.tap(2500);
  assert.strictEqual(bpm4, 120);

  // Irregular interval: 600ms (100 BPM)
  tracker.tap(3100);
  // Average delta of [500, 500, 500, 600] = 525ms -> 60000 / 525 = 114 BPM
  assert.strictEqual(tracker.getBPM(), 114);

  // Long pause resets history
  tracker.tap(10000);
  assert.strictEqual(tracker.getBPM(), null);
});

test('PingPongTapeDelay parameter management', () => {
  const delay = new PingPongTapeDelay({ bpm: 140, subdivision: '1/16' });
  assert.strictEqual(delay.bpm, 140);
  assert.strictEqual(delay.subdivision, '1/16');

  delay.setBpm(90);
  assert.strictEqual(delay.bpm, 90);

  delay.setSubdivision('dotted_1/8');
  assert.strictEqual(delay.subdivision, 'dotted_1/8');
});

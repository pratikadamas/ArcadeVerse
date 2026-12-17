const test = require('node:test');
const assert = require('node:assert/strict');
const { HOLD_MS, computeHoldProgress } = require('../assets/js/hold-to-reset-guard.js');

test('computeHoldProgress clamps between 0 and 1 over 800ms', () => {
  assert.equal(HOLD_MS, 800);
  assert.equal(computeHoldProgress(-10, 800), 0);
  assert.equal(computeHoldProgress(400, 800), 0.5);
  assert.equal(computeHoldProgress(1200, 800), 1);
});

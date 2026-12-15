const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_DRUM, stepDrumIndex, computeFlipSteps } = require('../assets/js/vfx-split-flap-board.js');

test('Split-flap drum wraps cleanly and converges to target character', () => {
  const steps = computeFlipSteps('8', '2', DEFAULT_DRUM);
  assert.ok(steps > 0);

  let idx = DEFAULT_DRUM.indexOf('8');
  const target = DEFAULT_DRUM.indexOf('2');
  for (let i = 0; i < steps; i++) {
    idx = stepDrumIndex(idx, target, DEFAULT_DRUM.length);
  }
  assert.equal(idx, target);
  assert.equal(DEFAULT_DRUM[idx], '2');
});

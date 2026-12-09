const test = require('node:test');
const assert = require('node:assert/strict');
const reverb = require('../assets/js/moorer-algorithmic-reverb.js');

test('Moorer damped comb and allpass impulse decay remains bounded and stable', () => {
  const ir = reverb.processImpulse(8000, 0.84, 0.35);
  assert.equal(ir.length, 8000);
  let maxVal = 0;
  for (let i = 0; i < ir.length; i++) {
    assert.ok(Number.isFinite(ir[i]), 'Sample must be finite');
    maxVal = Math.max(maxVal, Math.abs(ir[i]));
  }
  assert.ok(maxVal <= 1.5, 'Impulse response must remain bounded');
});

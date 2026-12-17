const test = require('node:test');
const assert = require('node:assert/strict');
const { simulateSawariPluck } = require('../assets/js/sawari-bridge-string-synth.js');

test('Sawari waveguide pluck remains bounded and decays passively', () => {
  const out = simulateSawariPluck(1024, 48, 0.9, 0.99);
  assert.equal(out.length, 1024);
  assert.ok(out.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.0));
  const headEnergy = out.slice(0, 64).reduce((a, b) => a + b * b, 0);
  const tailEnergy = out.slice(960).reduce((a, b) => a + b * b, 0);
  assert.ok(tailEnergy <= headEnergy);
});

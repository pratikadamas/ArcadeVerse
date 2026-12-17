const test = require('node:test');
const assert = require('node:assert/strict');
const { integrateSkinScatter } = require('../assets/js/preintegrated-sss-lut.js');

test('Pre-integrated SSS produces stronger red shadow bleed than green/blue', () => {
  const terminator = integrateSkinScatter(-0.15, 1.2);
  assert.ok(terminator.r > terminator.g, `Expected r > g, got ${terminator.r} vs ${terminator.g}`);
  assert.ok(terminator.g > terminator.b, `Expected g > b, got ${terminator.g} vs ${terminator.b}`);
  assert.ok(terminator.r <= 1 && terminator.b >= 0);
});

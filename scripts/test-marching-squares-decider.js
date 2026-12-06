const test = require('node:test');
const assert = require('node:assert/strict');
const MS = require('../assets/js/marching-squares-decider.js');

test('Asymptotic decider resolves bilinear saddle ambiguity deterministically', () => {
  assert.equal(MS.asymptoticSaddleValue(1, -1, -1, 1), 0);
  assert.equal(MS.resolveSaddleCase(2, -1, -1, 2, 0), 'connected');
  assert.equal(MS.resolveSaddleCase(1, -2, -2, 1, 0), 'separated');
});

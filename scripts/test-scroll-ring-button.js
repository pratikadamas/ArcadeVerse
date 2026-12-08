const test = require('node:test');
const assert = require('node:assert/strict');
const { computeScrollProgress } = require('../assets/js/scroll-ring-button.js');

test('computeScrollProgress clamps to [0, 1] and guards zero division', () => {
  assert.equal(computeScrollProgress(0, 800, 800), 0);
  assert.equal(computeScrollProgress(100, 500, 800), 0);
  assert.equal(computeScrollProgress(500, 1800, 800), 0.5);
  assert.equal(computeScrollProgress(1500, 1800, 800), 1);
});

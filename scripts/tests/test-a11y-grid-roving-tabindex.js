const test = require('node:test');
const assert = require('node:assert/strict');
const { computeNextGridIndex, isTextInput } = require('../../assets/standalone/js/a11y-grid-roving-tabindex.js');

test('computeNextGridIndex navigates 2D grid across variable columns and clamps bounds', () => {
  assert.equal(computeNextGridIndex(1, 'ArrowDown', 10, 4), 5);
  assert.equal(computeNextGridIndex(5, 'ArrowUp', 10, 4), 1);
  assert.equal(computeNextGridIndex(0, 'ArrowLeft', 10, 4), 0);
  assert.equal(computeNextGridIndex(8, 'ArrowDown', 10, 4), 9);
  assert.equal(computeNextGridIndex(4, 'Home', 10, 4), 0);
  assert.equal(computeNextGridIndex(4, 'End', 10, 4), 9);
});

test('isTextInput skips active text inputs', () => {
  assert.equal(isTextInput({ tagName: 'INPUT' }), true);
  assert.equal(isTextInput({ tagName: 'DIV' }), false);
});

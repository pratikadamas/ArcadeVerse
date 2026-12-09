const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../assets/js/modal-aspect-presets.js');

test('modal aspect presets validate tokens and compute exact box proportions', () => {
  assert.equal(presets.isValidPreset('4:3'), true);
  assert.equal(presets.isValidPreset('21:9'), false);
  const box43 = presets.computeFrameSize('4:3', 1200, 600);
  assert.deepEqual(box43, { width: 800, height: 600 });
  const box11 = presets.computeFrameSize('1:1', 1000, 500);
  assert.deepEqual(box11, { width: 500, height: 500 });
});

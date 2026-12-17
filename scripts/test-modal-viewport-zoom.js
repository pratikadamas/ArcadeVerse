const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizePreset, nextZoomPreset, readZoomPreset, writeZoomPreset } = require('../assets/js/modal-viewport-zoom.js');

test('Zoom stepper cycles presets and falls back to Fit on invalid input', () => {
  assert.equal(normalizePreset('invalid'), 'Fit');
  assert.equal(nextZoomPreset('75%'), '100%');
  assert.equal(nextZoomPreset('100%'), '125%');
  assert.equal(nextZoomPreset('125%'), 'Fit');
  assert.equal(nextZoomPreset('Fit'), '75%');

  const store = new Map();
  const mock = { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v) };
  writeZoomPreset(mock, '125%');
  assert.equal(readZoomPreset(mock), '125%');
});

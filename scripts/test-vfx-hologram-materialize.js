const test = require('node:test');
const assert = require('node:assert/strict');
const { computeScanState } = require('../assets/js/vfx-hologram-materialize.js');

test('Hologram materialize interpolates scan progress [0, 1] cleanly', () => {
  const s0 = computeScanState(0);
  const sMid = computeScanState(0.5);
  const s1 = computeScanState(1);

  assert.equal(s0.beamYPercent, 0);
  assert.equal(s0.done, false);
  assert.equal(sMid.beamYPercent, 50);
  assert.equal(s1.beamYPercent, 100);
  assert.equal(s1.done, true);
});

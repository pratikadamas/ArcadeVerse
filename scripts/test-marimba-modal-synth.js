const test = require('node:test');
const assert = require('node:assert/strict');
const { computeBarModes, synthesizeBarNote } = require('../assets/js/marimba-modal-synth.js');

test('marimba modal synth computes 1:4:10 undercut ratios and bounded decay', () => {
  const modes = computeBarModes(220, 1.0);
  assert.equal(modes[0].freq, 220);
  assert.equal(modes[1].freq, 880);
  assert.equal(modes[2].freq, 2200);

  const res = synthesizeBarNote(220, { durationSec: 0.4, tremoloHz: 5.5 });
  assert.equal(res.output.length, 17640);
  for (let i = 0; i < res.output.length; i++) {
    assert.ok(Math.abs(res.output[i]) <= 1.0);
  }
});

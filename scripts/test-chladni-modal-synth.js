const test = require('node:test');
const assert = require('node:assert/strict');
const Chladni = require('../assets/js/chladni-modal-synth.js');

test('Nodal-line zero excitation sin(m*pi*x) == 0 and eigenfrequency ordering', () => {
  const gainAtNode = Chladni.modalExcitationGain(2, 3, 0.5, 0.25);
  assert.ok(Math.abs(gainAtNode) < 1e-12, 'Strike at x=0.5 should not excite even m=2 mode');

  const modes = Chladni.computePlateModes(110, 4, 4, 1.0);
  for (let i = 1; i < modes.length; i++) {
    assert.ok(modes[i].freq >= modes[i - 1].freq, 'Eigenfrequencies must be non-decreasing');
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const Modes = require('../assets/js/room-modes-lab.js');

test('Fundamental axial mode equals c/(2L) and modes are sorted by frequency', () => {
  const L = 5.0;
  const modes = Modes.computeRoomModes(L, 4.0, 2.8, 3);
  const expected = Modes.SPEED_OF_SOUND / (2 * L);
  assert.ok(Math.abs(modes[0].freq - expected) < 1e-9);
  for (let i = 1; i < modes.length; i++) {
    assert.ok(modes[i].freq >= modes[i - 1].freq);
  }
});

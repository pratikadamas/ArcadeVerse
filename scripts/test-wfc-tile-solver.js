const test = require('node:test');
const assert = require('node:assert/strict');
const wfc = require('../assets/js/wfc-tile-solver.js');

test('WFC solver produces deterministic valid socket-matched boards', () => {
  const b1 = wfc.solveWfc(6, 6, 42);
  const b2 = wfc.solveWfc(6, 6, 42);
  assert.equal(wfc.validateBoard(b1, 6, 6), true);
  assert.deepEqual(b1.map((t) => t.id), b2.map((t) => t.id));
});

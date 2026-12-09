const test = require('node:test');
const assert = require('node:assert/strict');
const { chladniAmplitude, createChladniGrid } = require('../assets/js/chladni-plate-fdtd.js');

test('Chladni plate has symmetric nodal zeros along diagonal and bounded energy', () => {
  assert.ok(Math.abs(chladniAmplitude(0.5, 0.5, 3, 2)) < 1e-9);
  assert.ok(Math.abs(chladniAmplitude(0.25, 0.25, 4, 2)) < 1e-9);

  const g = createChladniGrid(24, 3, 5);
  assert.ok(g.maxEnergy <= 2.0 + 1e-6);
});

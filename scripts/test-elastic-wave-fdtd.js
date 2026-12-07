const test = require('node:test');
const assert = require('node:assert/strict');
const { createWaveGrid } = require('../assets/js/elastic-wave-fdtd.js');

test('2D elastic wave FDTD propagates through slit barrier', () => {
  const grid = createWaveGrid(40, 40, 0.22, 0.998);
  grid.setSlitBarrier(20, 17, 23);
  grid.pulse(12, 20, 2.0);
  for (let i = 0; i < 45; i++) grid.step();

  let rightEnergy = 0;
  for (let y = 1; y < 39; y++) {
    for (let x = 22; x < 39; x++) {
      const v = grid.pCurr[y * 40 + x];
      assert.ok(Number.isFinite(v));
      rightEnergy += v * v;
    }
  }
  assert.ok(rightEnergy > 1e-4, 'wave should diffract through slit');
});

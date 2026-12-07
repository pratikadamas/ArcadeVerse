const test = require('node:test');
const assert = require('node:assert/strict');
const { lr4Split, split4Band } = require('../assets/js/linkwitz-riley-crossover.js');

test('LR4 crossover splits low and high frequencies and sums near unity', () => {
  const sr = 44100;
  const n = 2048;
  const impulse = new Float32Array(n);
  impulse[0] = 1.0;

  const { low, high } = lr4Split(impulse, 1000, sr);
  let energySum = 0;
  for (let i = 0; i < n; i++) {
    const s = low[i] + high[i];
    energySum += s * s;
  }
  assert.ok(Math.abs(energySum - 1.0) < 0.05, `expected near-unity energy, got ${energySum}`);

  const bands = split4Band(impulse, [120, 1200, 5500], sr);
  assert.equal(bands.sub.length, n);
  assert.equal(bands.air.length, n);
});

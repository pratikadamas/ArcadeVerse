const test = require('node:test');
const assert = require('node:assert/strict');
const Vec = require('../assets/js/vector-crossfade-synth.js');

test('Bilinear corner weights sum to 1.0 and reproduce exact corners', () => {
  const w = Vec.bilinearWeights(0.3, 0.7);
  assert.ok(Math.abs(w.a + w.b + w.c + w.d - 1.0) < 1e-12);

  const wa = new Float64Array([1, 2, 3]);
  const wb = new Float64Array([4, 5, 6]);
  const wc = new Float64Array([7, 8, 9]);
  const wd = new Float64Array([10, 11, 12]);
  assert.deepEqual(Array.from(Vec.morphWavetables(wa, wb, wc, wd, 0, 0)), [1, 2, 3]);
  assert.deepEqual(Array.from(Vec.morphWavetables(wa, wb, wc, wd, 1, 1)), [10, 11, 12]);
});

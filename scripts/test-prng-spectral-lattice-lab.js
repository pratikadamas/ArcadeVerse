const test = require('node:test');
const assert = require('node:assert/strict');
const { createPcg32, createMulberry32, chiSquaredUniform } = require('../assets/js/prng-spectral-lattice-lab.js');

test('PCG32 and Mulberry32 are deterministic and pass uniform chi-squared bounds', () => {
  const p1 = createPcg32(42n, 54n);
  const p2 = createPcg32(42n, 54n);
  assert.equal(p1(), p2());

  const m = createMulberry32(1337);
  const samples = Array.from({ length: 1600 }, () => m());
  const chi2 = chiSquaredUniform(samples, 16);
  assert.ok(chi2 < 35, `Expected chi2 < 35 for uniform PRNG, got ${chi2}`);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { generateSobol2D, generateHalton2D, computeStarDiscrepancyL2 } = require('../assets/js/sobol-discrepancy-lab.js');

test('Sobol and Halton sequences are deterministic and achieve lower L2 star discrepancy than clustered points', () => {
  const s1 = generateSobol2D(64);
  const s2 = generateSobol2D(64);
  assert.deepEqual(s1, s2);

  const halton = generateHalton2D(64);
  const dSobol = computeStarDiscrepancyL2(s1);
  const dHalton = computeStarDiscrepancyL2(halton);
  const clustered = Array.from({ length: 64 }, () => ({ x: 0.1, y: 0.1 }));
  const dClustered = computeStarDiscrepancyL2(clustered);

  assert.ok(dSobol < dClustered);
  assert.ok(dHalton < dClustered);
});

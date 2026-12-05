const test = require('node:test');
const assert = require('node:assert/strict');
const Radiosity = require('../assets/js/radiosity-gi-lab.js');

test('form-factor reciprocity A_i * F_ij == A_j * F_ji and non-negativity', () => {
  const p1 = Radiosity.createPatch(0, 0, 0, 1, 0, { nx: 0, ny: 1 });
  const p2 = Radiosity.createPatch(1, 0.2, 1, 0.8, 1, { nx: 0, ny: -1 });
  const f12 = Radiosity.computeFormFactor(p1, p2, [p1, p2], 12);
  const f21 = Radiosity.computeFormFactor(p2, p1, [p1, p2], 12);

  assert.ok(f12 > 0, 'F_12 should be positive');
  assert.ok(f21 > 0, 'F_21 should be positive');
  const lhs = p1.area * f12;
  const rhs = p2.area * f21;
  assert.ok(Math.abs(lhs - rhs) < 1e-6, `Reciprocity failed: ${lhs} vs ${rhs}`);
});

test('form-factor matrix energy conservation and Gauss-Seidel bounce propagation', () => {
  const patches = Radiosity.createCornellBoxPatches(4);
  const ff = Radiosity.buildFormFactorMatrix(patches, 6);

  for (let i = 0; i < patches.length; i++) {
    let rowSum = 0;
    for (let j = 0; j < patches.length; j++) {
      assert.ok(ff[i][j] >= 0, 'Form factor must be non-negative');
      rowSum += ff[i][j];
    }
    assert.ok(rowSum <= 1.000001, `Row sum ${rowSum} exceeds 1`);
  }

  for (let k = 0; k < 6; k++) {
    Radiosity.stepGaussSeidel(patches, ff);
  }

  const floorPatches = patches.filter((p) => p.label === 'floor');
  assert.ok(floorPatches.length > 0);
  for (const fp of floorPatches) {
    assert.ok(fp.radiosity[0] > 0.1, 'Floor should receive bounced radiosity');
  }
});

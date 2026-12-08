const test = require('node:test');
const assert = require('node:assert/strict');
const { CVD_MATRICES } = require('../assets/js/cvd-preview-toggle.js');

test('CVD transformation matrices have RGB row sums equal to 1.0', () => {
  for (const [mode, m] of Object.entries(CVD_MATRICES)) {
    assert.equal(m.length, 20, `${mode} should have 20 elements`);
    for (let r = 0; r < 3; r++) {
      const rowSum = m[r * 5] + m[r * 5 + 1] + m[r * 5 + 2];
      assert.ok(Math.abs(rowSum - 1.0) < 1e-6, `${mode} row ${r} sum = ${rowSum}`);
    }
  }
});

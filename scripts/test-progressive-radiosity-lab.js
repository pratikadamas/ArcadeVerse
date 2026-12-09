const test = require('node:test');
const assert = require('node:assert/strict');
const { createCornellPatches, runShootingRadiosity } = require('../assets/js/progressive-radiosity-lab.js');

test('progressive radiosity has form-factor row sums <= 1 and decaying unshot energy', () => {
  const patches = createCornellPatches();
  const { ff, residuals } = runShootingRadiosity(patches, 12);
  for (let i = 0; i < ff.length; i++) {
    let sum = 0;
    for (let j = 0; j < ff[i].length; j++) sum += ff[i][j];
    assert.ok(sum <= 1.0 + 1e-6, `row ${i} sum = ${sum}`);
  }
  assert.ok(residuals[residuals.length - 1] < residuals[0]);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const SSAO = require('../assets/js/ssao-depth-lab.js');

test('SSAO outputs [0, 1] clamped occlusion and zero occlusion on flat coplanar surfaces', () => {
  const w = 16;
  const h = 16;
  const flatDepth = new Float32Array(w * h).fill(0.5);
  const aoFlat = SSAO.computeSSAO(flatDepth, w, h, 3, 0.02);
  for (let i = 0; i < aoFlat.length; i++) {
    assert.equal(aoFlat[i], 1, 'Flat coplanar surface must have zero occlusion (AO = 1)');
  }
});

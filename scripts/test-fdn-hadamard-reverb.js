const test = require('node:test');
const assert = require('node:assert/strict');
const FDN = require('../assets/js/fdn-hadamard-reverb.js');

test('4x4 Hadamard matrix is orthogonal (H^T H = I) and FDN impulse decays stably', () => {
  const v = [1, 2, -1, 0.5];
  const hv = FDN.applyHadamard4(v);
  const normIn = v.reduce((s, x) => s + x * x, 0);
  const normOut = hv.reduce((s, x) => s + x * x, 0);
  assert.ok(Math.abs(normIn - normOut) < 1e-12);

  const ir = FDN.renderFDNImpulse([13, 19, 29, 37], 0.85, 512);
  let tailMax = 0;
  for (let i = 400; i < 512; i++) {
    if (Math.abs(ir[i]) > tailMax) tailMax = Math.abs(ir[i]);
  }
  assert.ok(tailMax < 0.25, 'FDN impulse should decay stably');
});

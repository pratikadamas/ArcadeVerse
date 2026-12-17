const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateBrdf } = require('../assets/js/ashikhmin-shirley-brdf.js');

test('Ashikhmin-Shirley BRDF satisfies Helmholtz reciprocity and positive bounds', () => {
  const n = [0, 0, 1];
  const u = [1, 0, 0];
  const w = [0, 1, 0];
  const l = [0.4, 0.2, Math.sqrt(1 - 0.16 - 0.04)];
  const v = [-0.3, 0.5, Math.sqrt(1 - 0.09 - 0.25)];
  const params = { nu: 140, nv: 25, rs: 0.8, rd: 0.15 };

  const f1 = evaluateBrdf(l, v, n, u, w, params);
  const f2 = evaluateBrdf(v, l, n, u, w, params);
  assert.ok(f1 > 0 && Number.isFinite(f1));
  assert.ok(Math.abs(f1 - f2) < 1e-12, `Reciprocity violated: ${f1} vs ${f2}`);
});

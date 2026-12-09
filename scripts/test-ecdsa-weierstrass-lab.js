const test = require('node:test');
const assert = require('node:assert/strict');
const { SECP256K1, pointAdd, scalarMul } = require('../assets/js/ecdsa-weierstrass-lab.js');

test('secp256k1 point addition satisfies P + (-P) = O and n*G = O', () => {
  const G = { x: SECP256K1.Gx, y: SECP256K1.Gy };
  const negG = { x: G.x, y: SECP256K1.p - G.y };
  assert.equal(pointAdd(G, negG), null);
  const g2 = pointAdd(G, G);
  assert.deepEqual(g2, scalarMul(2n, G));
  assert.equal(scalarMul(SECP256K1.n, G), null);
});

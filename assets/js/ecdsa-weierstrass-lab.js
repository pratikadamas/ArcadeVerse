/**
 * Pure-JS EdDSA / ECDSA secp256k1 & P-256 Point-Addition BigInt Lab (#2707)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EcdsaWeierstrassLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const SECP256K1 = {
    p: 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn,
    a: 0n,
    b: 7n,
    Gx: 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n,
    Gy: 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n,
    n: 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n,
  };

  const mod = (a, m) => ((a % m) + m) % m;

  function modInv(a, m) {
    let t = 0n, newT = 1n;
    let r = m, newR = mod(a, m);
    while (newR !== 0n) {
      const q = r / newR;
      [t, newT] = [newT, t - q * newT];
      [r, newR] = [newR, r - q * newR];
    }
    return mod(t, m);
  }

  function pointAdd(P, Q, curve = SECP256K1) {
    if (!P) return Q;
    if (!Q) return P;
    if (P.x === Q.x && mod(P.y + Q.y, curve.p) === 0n) return null;
    let lambda;
    if (P.x === Q.x && P.y === Q.y) {
      lambda = mod((3n * P.x * P.x + curve.a) * modInv(2n * P.y, curve.p), curve.p);
    } else {
      lambda = mod((Q.y - P.y) * modInv(Q.x - P.x, curve.p), curve.p);
    }
    const x3 = mod(lambda * lambda - P.x - Q.x, curve.p);
    const y3 = mod(lambda * (P.x - x3) - P.y, curve.p);
    return { x: x3, y: y3 };
  }

  function scalarMul(k, P, curve = SECP256K1) {
    let res = null;
    let addend = P;
    let scalar = k;
    while (scalar > 0n) {
      if (scalar & 1n) res = pointAdd(res, addend, curve);
      addend = pointAdd(addend, addend, curve);
      scalar >>= 1n;
    }
    return res;
  }

  function mountWeierstrassLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const G = { x: SECP256K1.Gx, y: SECP256K1.Gy };
    const G2 = pointAdd(G, G);
    container.innerHTML = `<div class="ewl-lab"><h2>secp256k1 Weierstrass BigInt Lab</h2><p>2*G.x = 0x${G2.x.toString(16).slice(0, 16)}...</p></div>`;
    return { G2 };
  }

  return { SECP256K1, pointAdd, scalarMul, mountWeierstrassLab };
}));

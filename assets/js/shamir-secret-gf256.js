/**
 * Deterministic Shamir's Secret Sharing GF(256) Threshold Split & Lagrange Lab (#2706)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ShamirSecretGF256 = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    EXP[i + 255] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }

  const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);
  const gfDiv = (a, b) => (a === 0 ? 0 : EXP[(LOG[a] + 255 - LOG[b]) % 255]);

  function splitSecret(secretBytes, k, n, seed = 7) {
    const shares = Array.from({ length: n }, (_, i) => ({ x: i + 1, y: new Uint8Array(secretBytes.length) }));
    let s = seed >>> 0;
    const nextByte = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s >>> 24) & 0xff; };

    for (let b = 0; b < secretBytes.length; b++) {
      const coeffs = [secretBytes[b]];
      for (let c = 1; c < k; c++) coeffs.push(nextByte());
      for (let i = 0; i < n; i++) {
        const xv = shares[i].x;
        let acc = 0;
        for (let c = k - 1; c >= 0; c--) {
          acc = gfMul(acc, xv) ^ coeffs[c];
        }
        shares[i].y[b] = acc;
      }
    }
    return shares;
  }

  function reconstructSecret(shares) {
    const len = shares[0].y.length;
    const out = new Uint8Array(len);
    for (let b = 0; b < len; b++) {
      let secret = 0;
      for (let i = 0; i < shares.length; i++) {
        let num = 1, den = 1;
        for (let j = 0; j < shares.length; j++) {
          if (i === j) continue;
          num = gfMul(num, shares[j].x);
          den = gfMul(den, shares[i].x ^ shares[j].x);
        }
        secret ^= gfMul(shares[i].y[b], gfDiv(num, den));
      }
      out[b] = secret;
    }
    return out;
  }

  function mountShamirLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const secret = new Uint8Array([65, 82, 67, 65, 68, 69]);
    const shares = splitSecret(secret, 3, 5);
    const rec = reconstructSecret(shares.slice(0, 3));
    container.innerHTML = `<div class="ssg-lab"><h2>Shamir's Secret Sharing GF(256)</h2><p>3-of-5 shares reconstructed: ${String.fromCharCode(...rec)}</p></div>`;
    return { shares, rec };
  }

  return { splitSecret, reconstructSecret, mountShamirLab };
}));

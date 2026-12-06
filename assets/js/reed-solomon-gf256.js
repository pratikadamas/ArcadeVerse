/**
 * Deterministic Reed-Solomon GF(256) Erasure-Coding & Syndrome Recovery Lab
 * Pure Vanilla JS + CSS3 GF(256) arithmetic (poly 0x11d) and systematic RS encoding.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ReedSolomonGF256 = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (function initTables() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function gfPow(a, p) {
    if (p === 0) return 1;
    if (a === 0) return 0;
    return EXP[(LOG[a] * p) % 255];
  }

  function generatorPoly(nsym) {
    let g = [1];
    for (let i = 0; i < nsym; i++) {
      const next = new Array(g.length + 1).fill(0);
      const root = gfPow(2, i);
      for (let j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= gfMul(g[j], root);
      }
      g = next;
    }
    return g;
  }

  function encodeRS(data, nsym) {
    const gen = generatorPoly(nsym);
    const out = new Uint8Array(data.length + nsym);
    out.set(data, 0);
    for (let i = 0; i < data.length; i++) {
      const coef = out[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j++) {
          out[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    out.set(data, 0);
    return out;
  }

  function computeSyndromes(codeword, nsym) {
    const synd = new Uint8Array(nsym);
    for (let i = 0; i < nsym; i++) {
      let val = 0;
      const x = gfPow(2, i);
      for (let j = 0; j < codeword.length; j++) {
        val = gfMul(val, x) ^ codeword[j];
      }
      synd[i] = val;
    }
    return synd;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'rs-lab-shell';
    root.innerHTML = '<h2>Reed-Solomon GF(256) Lab</h2><p>Systematic Parity Encoding &amp; Syndrome Check</p>';
    const pre = document.createElement('pre');
    pre.className = 'rs-lab-output';
    const cw = encodeRS(new Uint8Array([0x41, 0x42, 0x43]), 4);
    pre.textContent = 'Codeword: [' + Array.from(cw).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(' ') + ']';
    root.appendChild(pre);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    gfMul: gfMul,
    encodeRS: encodeRS,
    computeSyndromes: computeSyndromes,
    initUI: initUI
  };
}));

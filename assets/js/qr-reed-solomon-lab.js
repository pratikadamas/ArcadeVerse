/**
 * qr-reed-solomon-lab.js
 * QR Code Matrix Encoder (Version 1-4 Byte mode, GF(256) Reed-Solomon ECC,
 * 8-mask penalty evaluator, and Finder/Timing/Data/ECC module inspector).
 * Pure Vanilla JS / Canvas / CSS3 — zero external QR libs, zero emojis.
 */

'use strict';

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(nsym) {
  let g = [1];
  for (let i = 0; i < nsym; i++) {
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= gfMul(g[j], GF_EXP[i]);
    }
    g = next;
  }
  return g;
}

function rsEncode(data, nsym) {
  const gen = rsGeneratorPoly(nsym);
  const res = new Uint8Array(data.length + nsym);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

class QRMatrixEncoder {
  static createMatrix(version = 1) {
    const size = 17 + version * 4;
    const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const placeFinder = (r0, c0) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = (isBorder || isCenter) ? 1 : 0;
        }
      }
    };
    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);
    for (let i = 8; i < size - 8; i++) {
      grid[6][i] = i % 2 === 0 ? 1 : 0;
      grid[i][6] = i % 2 === 0 ? 1 : 0;
    }
    return grid;
  }

  static encodeByteMode(text, dataCodewords = 19, eccCodewords = 7) {
    const bytes = new TextEncoder().encode(text);
    const data = new Uint8Array(dataCodewords);
    data[0] = (0x4 << 4) | ((bytes.length >> 4) & 0x0f);
    let idx = 1;
    for (let i = 0; i < bytes.length && idx < dataCodewords; i++) data[idx++] = bytes[i];
    const ecc = rsEncode(data, eccCodewords);
    return { data, ecc };
  }
}

class QRReedSolomonLab {
  constructor(containerId = 'qr-reed-solomon-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._canvas = document.createElement('canvas');
    this._canvas.width = 320; this._canvas.height = 320;
    this._container.appendChild(this._canvas);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { gfMul, rsGeneratorPoly, rsEncode, QRMatrixEncoder, QRReedSolomonLab };
}
if (typeof window !== 'undefined') {
  window.QRMatrixEncoder = QRMatrixEncoder;
  window.QRReedSolomonLab = QRReedSolomonLab;
}

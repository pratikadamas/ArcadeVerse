/**
 * hamming-crc-lab.js
 * IEEE 802.3 CRC32 lookup-table generator, Adler-32 rolling checksum,
 * and Hamming(7,4) single-bit ECC encoder/syndrome-corrector.
 * Pure Vanilla JS / CSS3 — zero external libs, zero emojis.
 */

'use strict';

const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(str) {
  let crc = 0xffffffff;
  for (let i = 0; i < str.length; i++) {
    crc = CRC32_TABLE[(crc ^ str.charCodeAt(i)) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(str) {
  let a = 1, b = 0;
  const MOD = 65521;
  for (let i = 0; i < str.length; i++) {
    a = (a + str.charCodeAt(i)) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

/**
 * Encode 4 data bits [d1, d2, d3, d4] into 7-bit Hamming(7,4) codeword:
 * positions 1..7: [p1, p2, d1, p3, d2, d3, d4] (0-indexed 0..6).
 */
function hammingEncode(d) {
  const [d1, d2, d3, d4] = d;
  const p1 = d1 ^ d2 ^ d4;
  const p2 = d1 ^ d3 ^ d4;
  const p3 = d2 ^ d3 ^ d4;
  return [p1, p2, d1, p3, d2, d3, d4];
}

function hammingDecodeAndCorrect(cw) {
  const b = cw.slice();
  const s1 = b[0] ^ b[2] ^ b[4] ^ b[6];
  const s2 = b[1] ^ b[2] ^ b[5] ^ b[6];
  const s3 = b[3] ^ b[4] ^ b[5] ^ b[6];
  const syndrome = (s3 << 2) | (s2 << 1) | s1;
  if (syndrome > 0 && syndrome <= 7) {
    b[syndrome - 1] ^= 1;
  }
  return { syndrome, corrected: b, data: [b[2], b[4], b[5], b[6]] };
}

class HammingCRCLab {
  constructor(containerId = 'hamming-crc-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { crc32, adler32, hammingEncode, hammingDecodeAndCorrect, HammingCRCLab };
}
if (typeof window !== 'undefined') {
  window.HammingCRCLab = HammingCRCLab;
}

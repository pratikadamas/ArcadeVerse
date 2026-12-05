/**
 * Deterministic RFC 1951 DEFLATE Bitstream & Canonical Huffman Decoder
 * Pure Vanilla JS + CSS3 parser supporting stored (BTYPE=00),
 * fixed Huffman (BTYPE=01), and dynamic Huffman (BTYPE=10) blocks.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DeflateBitstreamLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function BitReader(bytes) {
    this.bytes = bytes;
    this.bitPos = 0;
  }

  BitReader.prototype.readBits = function (n) {
    let val = 0;
    for (let i = 0; i < n; i++) {
      const byteIdx = this.bitPos >> 3;
      const bitIdx = this.bitPos & 7;
      if (byteIdx >= this.bytes.length) throw new Error('Unexpected end of DEFLATE stream');
      const bit = (this.bytes[byteIdx] >>> bitIdx) & 1;
      val |= bit << i;
      this.bitPos++;
    }
    return val;
  };

  BitReader.prototype.alignToByte = function () {
    const rem = this.bitPos & 7;
    if (rem !== 0) this.bitPos += 8 - rem;
  };

  function buildHuffmanTable(lengths) {
    let maxLen = 0;
    for (let i = 0; i < lengths.length; i++) {
      if (lengths[i] > maxLen) maxLen = lengths[i];
    }
    const blCount = new Int32Array(maxLen + 1);
    for (let i = 0; i < lengths.length; i++) {
      if (lengths[i] > 0) blCount[lengths[i]]++;
    }
    const nextCode = new Int32Array(maxLen + 1);
    let code = 0;
    for (let bits = 1; bits <= maxLen; bits++) {
      code = (code + blCount[bits - 1]) << 1;
      nextCode[bits] = code;
    }
    const table = new Map();
    for (let sym = 0; sym < lengths.length; sym++) {
      const len = lengths[sym];
      if (len > 0) {
        table.set(len + ':' + nextCode[len], sym);
        nextCode[len]++;
      }
    }
    return { table: table, maxLen: maxLen };
  }

  function decodeSymbol(reader, huff) {
    let code = 0;
    for (let len = 1; len <= huff.maxLen; len++) {
      code = (code << 1) | reader.readBits(1);
      const key = len + ':' + code;
      if (huff.table.has(key)) return huff.table.get(key);
    }
    throw new Error('Invalid Huffman code');
  }

  const LEN_BASE = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
    35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258
  ];
  const LEN_EXTRA = [
    0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
    3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0
  ];
  const DIST_BASE = [
    1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
    257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577
  ];
  const DIST_EXTRA = [
    0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
    7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13
  ];
  const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

  function getFixedTables() {
    const litLens = new Array(288);
    for (let i = 0; i <= 143; i++) litLens[i] = 8;
    for (let i = 144; i <= 255; i++) litLens[i] = 9;
    for (let i = 256; i <= 279; i++) litLens[i] = 7;
    for (let i = 280; i <= 287; i++) litLens[i] = 8;
    const distLens = new Array(32).fill(5);
    return { lit: buildHuffmanTable(litLens), dist: buildHuffmanTable(distLens) };
  }

  function inflateRawWithTrace(bytes) {
    const reader = new BitReader(bytes);
    const out = [];
    const blocks = [];
    let bfinal = 0;

    do {
      bfinal = reader.readBits(1);
      const btype = reader.readBits(2);
      blocks.push({ bfinal: bfinal, btype: btype });

      if (btype === 0) {
        reader.alignToByte();
        const len = reader.readBits(16);
        reader.readBits(16); // nlen
        for (let i = 0; i < len; i++) out.push(reader.readBits(8));
      } else if (btype === 1 || btype === 2) {
        let litHuff, distHuff;
        if (btype === 1) {
          const fixed = getFixedTables();
          litHuff = fixed.lit;
          distHuff = fixed.dist;
        } else {
          const hlit = reader.readBits(5) + 257;
          const hdist = reader.readBits(5) + 1;
          const hclen = reader.readBits(4) + 4;
          const clLens = new Array(19).fill(0);
          for (let i = 0; i < hclen; i++) clLens[CL_ORDER[i]] = reader.readBits(3);
          const clHuff = buildHuffmanTable(clLens);
          const allLens = [];
          while (allLens.length < hlit + hdist) {
            const sym = decodeSymbol(reader, clHuff);
            if (sym < 16) allLens.push(sym);
            else if (sym === 16) {
              const rep = reader.readBits(2) + 3;
              const prev = allLens[allLens.length - 1];
              for (let r = 0; r < rep; r++) allLens.push(prev);
            } else if (sym === 17) {
              const rep = reader.readBits(3) + 3;
              for (let r = 0; r < rep; r++) allLens.push(0);
            } else {
              const rep = reader.readBits(7) + 11;
              for (let r = 0; r < rep; r++) allLens.push(0);
            }
          }
          litHuff = buildHuffmanTable(allLens.slice(0, hlit));
          distHuff = buildHuffmanTable(allLens.slice(hlit));
        }

        while (true) {
          const sym = decodeSymbol(reader, litHuff);
          if (sym < 256) {
            out.push(sym);
          } else if (sym === 256) {
            break;
          } else {
            const lenIdx = sym - 257;
            const length = LEN_BASE[lenIdx] + reader.readBits(LEN_EXTRA[lenIdx]);
            const distSym = decodeSymbol(reader, distHuff);
            const dist = DIST_BASE[distSym] + reader.readBits(DIST_EXTRA[distSym]);
            for (let k = 0; k < length; k++) {
              out.push(out[out.length - dist]);
            }
          }
        }
      } else {
        throw new Error('Reserved DEFLATE BTYPE=3');
      }
    } while (!bfinal);

    return { bytes: new Uint8Array(out), blocks: blocks };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'deflate-lab-shell';

    const header = document.createElement('div');
    header.className = 'deflate-lab-header';
    header.innerHTML = '<h2>RFC 1951 DEFLATE Bitstream Decoder</h2><p>BFINAL, BTYPE &amp; Canonical Huffman Block Inspector</p>';

    const output = document.createElement('pre');
    output.className = 'deflate-lab-output';
    output.textContent = 'Ready to inspect raw DEFLATE streams.';

    root.appendChild(header);
    root.appendChild(output);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    inflateRawWithTrace: inflateRawWithTrace,
    initUI: initUI
  };
}));

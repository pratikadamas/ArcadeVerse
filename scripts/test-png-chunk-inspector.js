'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const P = require('../assets/js/png-chunk-inspector.js');

const rnd = n => crypto.randomInt(0, n);
const randBytes = n => new Uint8Array(crypto.randomBytes(n));

/* ---------- Independent fixture encoder (bitwise CRC, node zlib, forward filters) ---------- */

function slowCrc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data, opts) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), Buffer.from(data)]);
  const crc = opts && opts.crc !== undefined ? opts.crc : slowCrc32(body);
  return Buffer.concat([u32(data.length), body, u32(crc)]);
}

function ihdrData(w, h, depth, ct, interlace) {
  return Buffer.concat([u32(w), u32(h), Buffer.from([depth, ct, 0, 0, interlace || 0])]);
}

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** Apply a forward PNG filter to one scanline. */
function filterRow(type, cur, prior, bpp) {
  const out = Buffer.alloc(cur.length + 1);
  out[0] = type;
  for (let i = 0; i < cur.length; i++) {
    const a = i >= bpp ? cur[i - bpp] : 0;
    const b = prior ? prior[i] : 0;
    const c = prior && i >= bpp ? prior[i - bpp] : 0;
    const pred = [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][type];
    out[i + 1] = (cur[i] - pred) & 255;
  }
  return out;
}

/**
 * Build a PNG from raw scanlines. `passes` is a list of arrays of scanline Buffers.
 * Returns { png, original } where original is the concatenated scanline bytes.
 */
function encodePng({ width, height, depth, ct, interlace, passes, filterFor, extraChunks, idatSplit }) {
  const bpp = P.bytesPerPixel(ct, depth);
  const filtered = [];
  let rowNo = 0;
  for (const rows of passes) {
    let prior = null;
    for (const row of rows) {
      filtered.push(filterRow(filterFor(rowNo++), row, prior, bpp));
      prior = row;
    }
  }
  const z = zlib.deflateSync(Buffer.concat(filtered));
  const parts = [SIG, chunk('IHDR', ihdrData(width, height, depth, ct, interlace))];
  (extraChunks || []).forEach(c => parts.push(c));
  const split = idatSplit || z.length;
  for (let at = 0; at < z.length; at += split) parts.push(chunk('IDAT', z.subarray(at, at + split)));
  parts.push(chunk('IEND', Buffer.alloc(0)));
  return { png: new Uint8Array(Buffer.concat(parts)), original: Buffer.concat(passes.flat()) };
}

function randomImage({ width, height, depth, ct, interlace, filterFor, extraChunks, idatSplit }) {
  const layout = P.passLayout({ width, height, colourType: ct, bitDepth: depth, interlace: interlace || 0 });
  const passes = layout.map(p => Array.from({ length: p.height }, () => Buffer.from(randBytes(p.rowBytes))));
  return encodePng({ width, height, depth, ct, interlace: interlace || 0, passes, filterFor, extraChunks, idatSplit });
}

/* ---------- CRC-32 and Adler-32 ---------- */

describe('CRC-32 and Adler-32', () => {
  it('matches known vectors', () => {
    assert.strictEqual(P.crc32(Buffer.from('123456789')), 0xcbf43926);
    assert.strictEqual(P.crc32(new Uint8Array(0)), 0);
    assert.strictEqual(P.crc32(Buffer.from('IEND')), 0xae426082);
    assert.strictEqual(P.adler32(Buffer.from('Wikipedia')), 0x11e60398);
  });

  it('agrees with a bitwise CRC and with node zlib on random data', () => {
    for (let i = 0; i < 60; i++) {
      const data = randBytes(rnd(2000));
      assert.strictEqual(P.crc32(data), slowCrc32(data));
      if (typeof zlib.crc32 === 'function') assert.strictEqual(P.crc32(data), zlib.crc32(data));
    }
  });

  it('honours the start and end bounds', () => {
    const data = Buffer.from('xx123456789yy');
    assert.strictEqual(P.crc32(data, 2, 11), 0xcbf43926);
  });
});

/* ---------- Inflate against node:zlib ---------- */

describe('inflate', () => {
  const options = [
    { level: 0 }, { level: 1 }, { level: 6 }, { level: 9 },
    { strategy: zlib.constants.Z_FIXED }, { strategy: zlib.constants.Z_HUFFMAN_ONLY },
    { strategy: zlib.constants.Z_RLE }, { level: 9, memLevel: 9, strategy: zlib.constants.Z_FILTERED }
  ];

  function sample(kind, n) {
    if (kind === 0) return randBytes(n);
    if (kind === 1) return new Uint8Array(n).fill(rnd(256));
    const out = new Uint8Array(n);
    const words = Array.from({ length: 6 }, () => randBytes(1 + rnd(12)));
    let at = 0;
    while (at < n) {
      const w = words[rnd(words.length)];
      out.set(w.subarray(0, Math.min(w.length, n - at)), at);
      at += w.length;
    }
    return out;
  }

  it('round-trips random, constant and repetitive data for every compressor setting', () => {
    for (const opt of options) {
      for (let kind = 0; kind < 3; kind++) {
        for (const n of [0, 1, 2, 255, 1000, 70000]) {
          const data = sample(kind, n);
          const z = P.zlibDecompress(zlib.deflateSync(Buffer.from(data), opt));
          assert.ok(z.ok, JSON.stringify(opt) + ' kind ' + kind + ' n ' + n + ': ' + z.error);
          assert.strictEqual(z.adlerOk, true);
          assert.deepStrictEqual(Buffer.from(z.data), Buffer.from(data));
        }
      }
    }
  });

  it('decodes all three block types', () => {
    const text = Buffer.from('abcabcabcabcabcabc hello hello hello '.repeat(40));
    const stored = zlib.deflateSync(text, { level: 0 });
    const fixed = zlib.deflateSync(text, { strategy: zlib.constants.Z_FIXED });
    const varied = Buffer.from(Array.from({ length: 3000 }, (_, i) => 97 + ((i * i + (i >> 3)) % 23)));
    const dynamic = zlib.deflateSync(varied, { level: 9 });
    assert.strictEqual((stored[2] >> 1) & 3, 0);
    assert.strictEqual((fixed[2] >> 1) & 3, 1);
    assert.strictEqual((dynamic[2] >> 1) & 3, 2);
    assert.deepStrictEqual(Buffer.from(P.zlibDecompress(stored).data), text);
    assert.deepStrictEqual(Buffer.from(P.zlibDecompress(fixed).data), text);
    assert.deepStrictEqual(Buffer.from(P.zlibDecompress(dynamic).data), varied);
  });

  it('inflates the stored-block writer used by the sample generator', () => {
    for (const n of [0, 5, 65535, 65536, 140000]) {
      const data = randBytes(n);
      const z = P.zlibDecompress(P.deflateStored(data));
      assert.ok(z.ok && z.adlerOk, 'n ' + n + ': ' + z.error);
      assert.deepStrictEqual(Buffer.from(z.data), Buffer.from(data));
      assert.deepStrictEqual(zlib.inflateSync(Buffer.from(P.deflateStored(data))), Buffer.from(data));
    }
  });

  it('reports bad input without throwing', () => {
    const good = zlib.deflateSync(Buffer.from('some data to compress, some data to compress'));
    assert.match(P.zlibDecompress(new Uint8Array([0x78])).error, /shorter/);
    assert.match(P.zlibDecompress(new Uint8Array([0x79, 0x9c, 0, 0])).error, /method/);
    assert.match(P.zlibDecompress(new Uint8Array([0x78, 0x9d, 0, 0])).error, /check bits/);
    const bad = Uint8Array.from(good);
    bad[bad.length - 1] ^= 0xff;
    const r = P.zlibDecompress(bad);
    assert.strictEqual(r.adlerOk, false);
    assert.match(r.error, /Adler/);
    assert.ok(!P.zlibDecompress(good.subarray(0, good.length - 8)).ok);
    assert.match(P.zlibDecompress(new Uint8Array([0x78, 0x9c, 0x07])).error, /block type/);
  });

  it('survives random garbage and enforces the output limit', () => {
    for (let i = 0; i < 200; i++) {
      const junk = randBytes(1 + rnd(60));
      junk[0] = 0x78; junk[1] = 0x9c;
      const r = P.zlibDecompress(junk);
      assert.strictEqual(typeof r.ok, 'boolean');
    }
    const bomb = zlib.deflateSync(Buffer.alloc(1000000));
    const r = P.zlibDecompress(bomb, { maxOutput: 5000 });
    assert.ok(!r.ok);
    assert.match(r.error, /size limit/);
  });
});

/* ---------- Paeth and the other filters ---------- */

describe('Paeth predictor', () => {
  it('matches hand-computed values and the tie-break order', () => {
    assert.strictEqual(P.paethPredictor(0, 0, 0), 0);
    assert.strictEqual(P.paethPredictor(10, 20, 10), 20);
    assert.strictEqual(P.paethPredictor(20, 10, 10), 20);
    assert.strictEqual(P.paethPredictor(10, 10, 20), 10);
    assert.strictEqual(P.paethPredictor(100, 50, 75), 75);
    assert.strictEqual(P.paethPredictor(100, 50, 140), 50);
    assert.strictEqual(P.paethPredictor(50, 100, 140), 50);
    assert.strictEqual(P.paethPredictor(255, 0, 0), 255);
    assert.strictEqual(P.paethPredictor(0, 255, 255), 0);
    assert.strictEqual(P.paethPredictor(30, 30, 0), 30);
  });

  it('agrees with the specification formula over a dense grid', () => {
    for (let a = 0; a < 256; a += 5) {
      for (let b = 0; b < 256; b += 7) {
        for (let c = 0; c < 256; c += 11) assert.strictEqual(P.paethPredictor(a, b, c), paeth(a, b, c));
      }
    }
  });

  it('always returns one of its three inputs', () => {
    for (let i = 0; i < 2000; i++) {
      const a = rnd(256), b = rnd(256), c = rnd(256);
      assert.ok([a, b, c].includes(P.paethPredictor(a, b, c)));
    }
  });
});

describe('scanline unfiltering', () => {
  const ihdr = (width, height, depth, ct, interlace) => ({ width, height, bitDepth: depth, colourType: ct, interlace: interlace || 0 });

  it('reverses each filter type on a hand-built 3 pixel RGB image', () => {
    // two rows of 3 RGB pixels; original values chosen by hand
    const row0 = [10, 20, 30, 12, 22, 32, 15, 25, 35];
    const row1 = [11, 21, 31, 14, 24, 34, 20, 30, 40];
    const h = ihdr(3, 2, 8, 2);
    const mk = (f0, f1) => {
      const a = filterRow(f0, Buffer.from(row0), null, 3);
      const b = filterRow(f1, Buffer.from(row1), Buffer.from(row0), 3);
      return Buffer.concat([a, b]);
    };
    for (let f0 = 0; f0 < 5; f0++) {
      for (let f1 = 0; f1 < 5; f1++) {
        const r = P.unfilterScanlines(mk(f0, f1), h);
        assert.ok(r.ok);
        assert.deepStrictEqual(Array.from(r.pixels), row0.concat(row1), 'filters ' + f0 + ',' + f1);
        assert.deepStrictEqual(r.rows.map(x => x.filter), [f0, f1]);
      }
    }
  });

  it('uses the left neighbour of the previous pixel, not the previous byte, for bpp > 1', () => {
    const raw = Buffer.from([1, 5, 6, 7, 8, 9, 10]); // Sub on 2 RGB-ish pixels
    const r = P.unfilterScanlines(raw, ihdr(2, 1, 8, 2));
    assert.deepStrictEqual(Array.from(r.pixels), [5, 6, 7, 13, 15, 17]);
  });

  it('uses floor((a + b) / 2) for Average', () => {
    const raw = Buffer.concat([Buffer.from([0, 255, 255]), Buffer.from([3, 1, 1])]);
    const r = P.unfilterScanlines(raw, ihdr(2, 2, 8, 0));
    // row 1: x0 = 1 + floor((0 + 255) / 2) = 128; x1 = 1 + floor((128 + 255) / 2) = 192
    assert.deepStrictEqual(Array.from(r.pixels), [255, 255, 128, 192]);
  });

  it('rejects a filter byte above 4 and short data', () => {
    const bad = P.unfilterScanlines(Buffer.from([5, 0, 0]), ihdr(2, 1, 8, 0));
    assert.ok(!bad.ok);
    assert.match(bad.error, /invalid filter type 5/);
    const short = P.unfilterScanlines(Buffer.from([0, 1]), ihdr(2, 1, 8, 0));
    assert.ok(!short.ok);
    assert.match(short.error, /ends inside scanline 0/);
  });

  it('computes row and pixel sizes for sub-byte depths', () => {
    assert.strictEqual(P.rowBytesFor(10, 0, 1), 2);
    assert.strictEqual(P.rowBytesFor(8, 0, 1), 1);
    assert.strictEqual(P.rowBytesFor(5, 3, 4), 3);
    assert.strictEqual(P.rowBytesFor(3, 6, 16), 24);
    assert.strictEqual(P.bytesPerPixel(0, 1), 1);
    assert.strictEqual(P.bytesPerPixel(6, 8), 4);
    assert.strictEqual(P.bytesPerPixel(2, 16), 6);
    assert.strictEqual(P.bytesPerPixel(4, 16), 4);
  });

  it('lists the Adam7 passes for known image sizes', () => {
    const layout = P.passLayout(ihdr(8, 8, 8, 0, 1));
    assert.deepStrictEqual(layout.map(p => [p.width, p.height]), [[1, 1], [1, 1], [2, 1], [2, 2], [4, 2], [4, 4], [8, 4]]);
    const small = P.passLayout(ihdr(1, 1, 8, 0, 1));
    assert.deepStrictEqual(small.map(p => [p.pass, p.width, p.height]), [[1, 1, 1]]);
    const five = P.passLayout(ihdr(5, 3, 8, 0, 1));
    assert.deepStrictEqual(five.map(p => [p.pass, p.width, p.height]), [[1, 1, 1], [2, 1, 1], [4, 1, 1], [5, 3, 1], [6, 2, 2], [7, 5, 1]]);
  });
});

/* ---------- Parsing: IHDR, chunk table and fixtures ---------- */

describe('IHDR and chunk parsing', () => {
  it('decodes IHDR dimensions, depth, colour type and interlace', () => {
    const { png } = randomImage({ width: 37, height: 11, depth: 8, ct: 6, filterFor: () => 0 });
    const r = P.parsePng(png);
    assert.deepStrictEqual(r.issues, []);
    assert.strictEqual(r.ihdr.width, 37);
    assert.strictEqual(r.ihdr.height, 11);
    assert.strictEqual(r.ihdr.bitDepth, 8);
    assert.strictEqual(r.ihdr.colourType, 6);
    assert.strictEqual(r.ihdr.colourTypeName, 'Truecolour + alpha');
    assert.strictEqual(r.ihdr.interlace, 0);
    assert.strictEqual(r.ihdr.channels, 4);
  });

  it('decodes large and unusual dimensions exactly', () => {
    const d = P.decodeIhdr(new Uint8Array(ihdrData(65537, 0x7fffffff, 16, 0, 1)));
    assert.strictEqual(d.width, 65537);
    assert.strictEqual(d.height, 0x7fffffff);
    assert.ok(d.ok);
    assert.strictEqual(d.interlaceName, 'Adam7');
    const bad = P.decodeIhdr(new Uint8Array(ihdrData(0, 5, 8, 0, 0)));
    assert.ok(!bad.ok);
    assert.match(bad.errors[0], /greater than zero/);
    assert.ok(!P.decodeIhdr(new Uint8Array(ihdrData(4, 4, 16, 3, 0))).ok);
    assert.ok(!P.decodeIhdr(new Uint8Array(ihdrData(4, 4, 8, 5, 0))).ok);
    assert.ok(!P.decodeIhdr(new Uint8Array(ihdrData(4, 4, 8, 0, 2))).ok);
    assert.ok(!P.decodeIhdr(new Uint8Array(12)).ok);
  });

  it('lists every chunk with offset, length, type and a verified CRC', () => {
    const text = chunk('tEXt', Buffer.from('Title\0Hello'));
    const { png } = randomImage({ width: 9, height: 9, depth: 8, ct: 2, filterFor: () => 1, extraChunks: [text], idatSplit: 60 });
    const r = P.parsePng(png);
    assert.deepStrictEqual(r.issues, []);
    assert.strictEqual(r.chunks[0].type, 'IHDR');
    assert.strictEqual(r.chunks[0].offset, 8);
    assert.strictEqual(r.chunks[0].length, 13);
    assert.strictEqual(r.chunks[1].type, 'tEXt');
    assert.strictEqual(r.chunks[1].offset, 8 + 25);
    assert.ok(r.chunks.filter(c => c.type === 'IDAT').length > 1);
    assert.strictEqual(r.chunks[r.chunks.length - 1].type, 'IEND');
    assert.ok(r.hasIend);
    let expect = 8;
    for (const c of r.chunks) {
      assert.strictEqual(c.offset, expect);
      assert.ok(c.crcOk, c.type);
      assert.strictEqual(c.crcStored, slowCrc32(Buffer.from(png.subarray(c.offset + 4, c.offset + 8 + c.length))));
      expect += c.length + 12;
    }
    assert.strictEqual(expect, png.length);
    assert.deepStrictEqual(r.text.map(t => [t.keyword, t.value]), [['Title', 'Hello']]);
    assert.strictEqual(r.chunks[0].critical, true);
    assert.strictEqual(r.chunks[1].critical, false);
  });

  it('reads PLTE entries for an indexed image', () => {
    const plte = chunk('PLTE', Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 9, 9, 9]));
    const { png } = randomImage({ width: 6, height: 4, depth: 2, ct: 3, filterFor: () => 2, extraChunks: [plte] });
    const r = P.parsePng(png);
    assert.deepStrictEqual(r.issues, []);
    assert.deepStrictEqual(r.palette, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [9, 9, 9]]);
  });
});

/* ---------- Corrupted CRC ---------- */

describe('corrupted CRC detection', () => {
  it('flags a flipped bit in the stored CRC and names the chunk', () => {
    const { png } = randomImage({ width: 8, height: 8, depth: 8, ct: 0, filterFor: () => 0 });
    const good = P.parsePng(png);
    const ihdr = good.chunks[0];
    const bad = Uint8Array.from(png);
    bad[ihdr.crcOffset + 3] ^= 0x01;
    const r = P.parsePng(bad);
    assert.strictEqual(r.chunks[0].crcOk, false);
    assert.strictEqual(r.chunks[0].crcStored, (good.chunks[0].crcStored ^ 1) >>> 0);
    assert.strictEqual(r.chunks[0].crcComputed, good.chunks[0].crcStored);
    assert.ok(r.chunks.slice(1).every(c => c.crcOk));
    assert.ok(r.issues.some(i => i.level === 'error' && /CRC-32 mismatch in IHDR chunk at offset 8/.test(i.message)));
  });

  it('flags a flipped bit in the chunk data', () => {
    const { png } = randomImage({ width: 8, height: 8, depth: 8, ct: 0, filterFor: () => 0 });
    const idat = P.parsePng(png).chunks.find(c => c.type === 'IDAT');
    const bad = Uint8Array.from(png);
    bad[idat.dataOffset + 4] ^= 0x80;
    const r = P.parsePng(bad);
    const hit = r.chunks.filter(c => !c.crcOk);
    assert.strictEqual(hit.length, 1);
    assert.strictEqual(hit[0].type, 'IDAT');
    assert.strictEqual(P.inspectPng(bad).crcFailures, 1);
  });

  it('flags a corrupted chunk type, since the CRC covers it', () => {
    const { png } = randomImage({ width: 4, height: 4, depth: 8, ct: 0, filterFor: () => 0 });
    const bad = Uint8Array.from(png);
    bad[8 + 4 + 3] ^= 0x20; // IHDR -> IHDr
    const r = P.parsePng(bad);
    assert.strictEqual(r.chunks[0].type, 'IHDr');
    assert.strictEqual(r.chunks[0].crcOk, false);
  });

  it('detects a single flipped bit anywhere in a chunk, for many positions', () => {
    const { png } = randomImage({ width: 5, height: 5, depth: 8, ct: 2, filterFor: () => 4 });
    const idat = P.parsePng(png).chunks.find(c => c.type === 'IDAT');
    for (let i = idat.offset + 4; i < idat.crcOffset + 4; i++) {
      const bad = Uint8Array.from(png);
      bad[i] ^= 1 << rnd(8);
      const r = P.parsePng(bad);
      assert.ok(r.issues.some(x => x.level === 'error'), 'byte ' + i);
    }
  });

  it('still reports the pixel stream state when the only fault is a bad CRC', () => {
    const { png, original } = randomImage({ width: 7, height: 6, depth: 8, ct: 0, filterFor: y => y % 5 });
    const idat = P.parsePng(png).chunks.find(c => c.type === 'IDAT');
    const bad = Uint8Array.from(png);
    bad[idat.crcOffset] ^= 0xff;
    const r = P.inspectPng(bad);
    assert.strictEqual(r.crcFailures, 1);
    assert.deepStrictEqual(Buffer.from(r.scan.pixels), original);
  });
});

/* ---------- Malformed files ---------- */

describe('malformed files', () => {
  const base = () => randomImage({ width: 6, height: 6, depth: 8, ct: 0, filterFor: () => 2 }).png;

  it('rejects a bad signature', () => {
    const bad = Uint8Array.from(base());
    bad[1] = 0x51;
    const r = P.parsePng(bad);
    assert.strictEqual(r.signatureOk, false);
    assert.strictEqual(r.chunks.length, 0);
    assert.match(r.issues[0].message, /signature/);
    assert.strictEqual(P.parsePng(Buffer.from('GIF89a plus some padding bytes')).signatureOk, false);
  });

  it('handles empty and tiny input', () => {
    assert.match(P.parsePng(new Uint8Array(0)).issues[0].message, /too short/);
    assert.match(P.parsePng(new Uint8Array(5)).issues[0].message, /too short/);
    const sigOnly = P.parsePng(new Uint8Array(SIG));
    assert.ok(sigOnly.signatureOk);
    assert.ok(sigOnly.issues.length === 0 || sigOnly.issues.every(i => i.level));
    assert.strictEqual(P.inspectPng(new Uint8Array(0)).scan, null);
  });

  it('detects truncation at every cut point without throwing', () => {
    const png = base();
    for (let cut = 0; cut < png.length - 1; cut++) {
      const r = P.inspectPng(png.subarray(0, cut));
      assert.ok(r.issues.some(i => i.level === 'error'), 'cut ' + cut);
    }
    const r = P.parsePng(png.subarray(0, png.length - 3));
    assert.match(r.issues.map(i => i.message).join('|'), /Truncated file/);
    assert.strictEqual(r.chunks[r.chunks.length - 1].truncated, true);
  });

  it('flags wrong chunk order', () => {
    const ihdr = chunk('IHDR', ihdrData(2, 2, 8, 0));
    const z = zlib.deflateSync(Buffer.from([0, 1, 2, 0, 3, 4]));
    const idat = chunk('IDAT', z);
    const iend = chunk('IEND', Buffer.alloc(0));
    const text = chunk('tEXt', Buffer.from('a\0b'));
    const plte = chunk('PLTE', Buffer.from([1, 2, 3]));
    const msgs = parts => P.parsePng(new Uint8Array(Buffer.concat([SIG, ...parts]))).issues.map(i => i.message).join('|');
    assert.match(msgs([idat, ihdr, iend]), /first chunk is IDAT/);
    assert.match(msgs([ihdr, iend, idat]), /IEND must be the last/);
    assert.match(msgs([ihdr, idat, plte, iend]), /PLTE must come before the first IDAT/);
    assert.match(msgs([ihdr, plte, idat, iend]), /PLTE is not allowed for colour type 0/);
    assert.match(msgs([ihdr, idat, text, idat, iend]), /IDAT chunks must be consecutive/);
    assert.match(msgs([ihdr, ihdr, idat, iend]), /2 IHDR chunks/);
    assert.match(msgs([ihdr, idat]), /Missing IEND/);
    assert.match(msgs([ihdr, iend]), /Missing IDAT/);
    assert.strictEqual(msgs([ihdr, idat, iend]), '');
    assert.match(msgs([ihdr, idat, iend, text]), /Wrong chunk order|trailing/);
  });

  it('requires PLTE for indexed colour and validates its size', () => {
    const ihdr = chunk('IHDR', ihdrData(2, 2, 8, 3));
    const idat = chunk('IDAT', zlib.deflateSync(Buffer.from([0, 0, 1, 0, 1, 0])));
    const iend = chunk('IEND', Buffer.alloc(0));
    const run = parts => P.parsePng(new Uint8Array(Buffer.concat([SIG, ...parts]))).issues.map(i => i.message).join('|');
    assert.match(run([ihdr, idat, iend]), /Missing PLTE/);
    assert.match(run([ihdr, chunk('PLTE', Buffer.from([1, 2, 3, 4])), idat, iend]), /multiple of 3/);
  });

  it('reports non-empty IEND, invalid IHDR and trailing bytes', () => {
    const z = chunk('IDAT', zlib.deflateSync(Buffer.from([0, 1])));
    const run = parts => P.parsePng(new Uint8Array(Buffer.concat([SIG, ...parts]))).issues.map(i => i.message).join('|');
    assert.match(run([chunk('IHDR', ihdrData(1, 1, 8, 0)), z, chunk('IEND', Buffer.from([1]))]), /IEND must be empty/);
    assert.match(run([chunk('IHDR', ihdrData(1, 1, 7, 0)), z, chunk('IEND', Buffer.alloc(0))]), /bit depth 7/);
    assert.match(run([chunk('IHDR', ihdrData(1, 1, 8, 0)), z, chunk('IEND', Buffer.alloc(0)), Buffer.from([1, 2, 3])]), /trailing data after IEND/);
  });

  it('survives random byte corruption of a valid file', () => {
    const png = base();
    for (let i = 0; i < 300; i++) {
      const bad = Uint8Array.from(png);
      for (let k = 0; k < 1 + rnd(4); k++) bad[rnd(bad.length)] = rnd(256);
      const r = P.inspectPng(bad);
      assert.ok(Array.isArray(r.issues));
    }
  });
});

/* ---------- End to end: unfiltered pixels equal the original ---------- */

describe('IDAT decoding reproduces the original pixels', () => {
  const cases = [
    { ct: 0, depth: 1 }, { ct: 0, depth: 2 }, { ct: 0, depth: 4 }, { ct: 0, depth: 8 }, { ct: 0, depth: 16 },
    { ct: 2, depth: 8 }, { ct: 2, depth: 16 }, { ct: 3, depth: 1 }, { ct: 3, depth: 4 }, { ct: 3, depth: 8 },
    { ct: 4, depth: 8 }, { ct: 4, depth: 16 }, { ct: 6, depth: 8 }, { ct: 6, depth: 16 }
  ];

  for (const c of cases) {
    it('colour type ' + c.ct + ' depth ' + c.depth + ' with all five filters', () => {
      const w = 13, h = 10;
      const plte = c.ct === 3 ? [chunk('PLTE', Buffer.alloc(3 * Math.min(256, 1 << c.depth), 7))] : [];
      const { png, original } = randomImage({ width: w, height: h, depth: c.depth, ct: c.ct, filterFor: y => y % 5, extraChunks: plte });
      const r = P.inspectPng(png);
      assert.deepStrictEqual(r.issues, []);
      assert.strictEqual(r.zlib.rawLength, r.zlib.expectedLength);
      assert.strictEqual(r.zlib.adlerOk, true);
      assert.deepStrictEqual(Buffer.from(r.scan.pixels), original);
      assert.deepStrictEqual(r.scan.rows.map(x => x.filter), Array.from({ length: h }, (_, y) => y % 5));
      assert.deepStrictEqual(r.scan.counts, [2, 2, 2, 2, 2]);
    });
  }

  it('every filter type alone, on larger random images', () => {
    for (let f = 0; f < 5; f++) {
      const { png, original } = randomImage({ width: 64, height: 48, depth: 8, ct: 6, filterFor: () => f, idatSplit: 4096 });
      const r = P.inspectPng(png);
      assert.deepStrictEqual(r.issues, []);
      assert.deepStrictEqual(Buffer.from(r.scan.pixels), original, 'filter ' + f);
      assert.strictEqual(r.scan.counts[f], 48);
      assert.strictEqual(r.scan.counts.reduce((a, b) => a + b, 0), 48);
    }
  });

  it('random filter choice per scanline, random sizes', () => {
    for (let i = 0; i < 25; i++) {
      const ct = [0, 2, 4, 6][rnd(4)];
      const depth = ct === 0 ? [1, 2, 4, 8, 16][rnd(5)] : [8, 16][rnd(2)];
      const filters = Array.from({ length: 40 }, () => rnd(5));
      const { png, original } = randomImage({ width: 1 + rnd(40), height: 1 + rnd(30), depth, ct, filterFor: y => filters[y] });
      const r = P.inspectPng(png);
      assert.deepStrictEqual(r.issues, []);
      assert.deepStrictEqual(Buffer.from(r.scan.pixels), original);
    }
  });

  it('Adam7 interlaced images, including tiny ones', () => {
    for (const [w, h] of [[1, 1], [2, 2], [5, 3], [8, 8], [17, 9], [3, 20]]) {
      const filters = Array.from({ length: 200 }, () => rnd(5));
      const { png, original } = randomImage({ width: w, height: h, depth: 8, ct: 2, interlace: 1, filterFor: y => filters[y] });
      const r = P.inspectPng(png);
      assert.deepStrictEqual(r.issues, []);
      assert.strictEqual(r.png.ihdr.interlace, 1);
      assert.deepStrictEqual(Buffer.from(r.scan.pixels), original, w + 'x' + h);
      assert.strictEqual(r.scan.rows.length, r.scan.passes.reduce((n, p) => n + p.height, 0));
    }
  });

  it('a single IDAT split across many chunks decodes the same', () => {
    const a = randomImage({ width: 20, height: 20, depth: 8, ct: 2, filterFor: y => y % 5, idatSplit: 7 });
    const r = P.inspectPng(a.png);
    assert.deepStrictEqual(r.issues, []);
    assert.deepStrictEqual(Buffer.from(r.scan.pixels), a.original);
    assert.ok(r.png.chunks.filter(c => c.type === 'IDAT').length > 10);
  });

  it('reports inflated data that is too short, too long or has a bad filter byte', () => {
    const mk = raw => new Uint8Array(Buffer.concat([
      SIG, chunk('IHDR', ihdrData(2, 2, 8, 0)), chunk('IDAT', zlib.deflateSync(Buffer.from(raw))), chunk('IEND', Buffer.alloc(0))
    ]));
    assert.match(P.inspectPng(mk([0, 1, 2, 0, 3])).issues.map(i => i.message).join('|'), /ends inside scanline 1/);
    assert.match(P.inspectPng(mk([0, 1, 2, 9, 3, 4])).issues.map(i => i.message).join('|'), /invalid filter type 9/);
    assert.match(P.inspectPng(mk([0, 1, 2, 0, 3, 4, 5, 6])).issues.map(i => i.message).join('|'), /extra byte/);
  });

  it('reports a damaged zlib stream inside IDAT', () => {
    const { png } = randomImage({ width: 16, height: 16, depth: 8, ct: 0, filterFor: () => 1 });
    const idat = P.parsePng(png).chunks.find(c => c.type === 'IDAT');
    const cut = Buffer.concat([
      SIG, chunk('IHDR', ihdrData(16, 16, 8, 0)),
      chunk('IDAT', Buffer.from(png.subarray(idat.dataOffset, idat.dataOffset + 6))), chunk('IEND', Buffer.alloc(0))
    ]);
    const r = P.inspectPng(new Uint8Array(cut));
    assert.ok(r.issues.some(i => /IDAT zlib stream/.test(i.message)));
  });
});

describe('built-in sample', () => {
  it('is a valid PNG with one chunk of each kind and all five filters', () => {
    const r = P.inspectPng(P.buildSamplePng());
    assert.deepStrictEqual(r.issues, []);
    assert.deepStrictEqual(r.png.chunks.map(c => c.type), ['IHDR', 'tEXt', 'IDAT', 'IEND']);
    assert.strictEqual(r.png.ihdr.width, 24);
    assert.strictEqual(r.png.ihdr.height, 15);
    assert.deepStrictEqual(r.scan.counts, [3, 3, 3, 3, 3]);
    assert.ok(zlib.inflateSync(Buffer.from(P.concatIdat(P.buildSamplePng(), r.png))).length === r.zlib.expectedLength);
  });

  it('the corrupted variant fails exactly one CRC, in IDAT', () => {
    const r = P.inspectPng(P.buildSamplePng({ corruptCrc: true }));
    assert.strictEqual(r.crcFailures, 1);
    assert.strictEqual(r.png.chunks.find(c => !c.crcOk).type, 'IDAT');
    assert.ok(r.scan.ok);
  });
});

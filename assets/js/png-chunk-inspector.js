/**
 * png-chunk-inspector.js
 * Offline PNG binary chunk inspector: signature and chunk parser with CRC-32
 * verification, IHDR / PLTE / tEXt / IEND decoding, a small pure-JS zlib
 * inflater (stored, fixed and dynamic Huffman blocks) for the concatenated
 * IDAT stream, and scanline unfiltering for all five PNG filter types
 * (None, Sub, Up, Average, Paeth) with a per-scanline filter breakdown.
 * Pure Vanilla JS / CSS3, no external libraries, runs in node and browsers.
 */

'use strict';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const FILTER_NAMES = ['None', 'Sub', 'Up', 'Average', 'Paeth'];
const COLOUR_TYPES = {
  0: { name: 'Greyscale', channels: 1, depths: [1, 2, 4, 8, 16] },
  2: { name: 'Truecolour', channels: 3, depths: [8, 16] },
  3: { name: 'Indexed', channels: 1, depths: [1, 2, 4, 8] },
  4: { name: 'Greyscale + alpha', channels: 2, depths: [8, 16] },
  6: { name: 'Truecolour + alpha', channels: 4, depths: [8, 16] }
};
const MAX_DIMENSION = 0x7fffffff;
const DEFAULT_MAX_OUTPUT = 64 * 1024 * 1024;

/* ---------- CRC-32 and Adler-32 ---------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC-32 (IEEE 802.3, as used by PNG) over bytes[start, end). Returns an unsigned 32-bit number. */
function crc32(bytes, start, end) {
  let c = 0xffffffff;
  const from = start === undefined ? 0 : start;
  const to = end === undefined ? bytes.length : end;
  for (let i = from; i < to; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Adler-32 checksum used by the zlib trailer. */
function adler32(bytes) {
  let a = 1, b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/* ---------- Inflate (RFC 1951) and zlib wrapper (RFC 1950) ---------- */

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** Canonical Huffman table from code lengths (counts per length plus sorted symbols). */
function buildHuffman(lengths, n) {
  const count = new Uint16Array(16);
  const symbol = new Uint16Array(n);
  for (let i = 0; i < n; i++) count[lengths[i]]++;
  let left = 1;
  for (let len = 1; len < 16; len++) {
    left <<= 1;
    left -= count[len];
    if (left < 0) throw new Error('over-subscribed Huffman code lengths');
  }
  const offs = new Uint16Array(16);
  for (let len = 1; len < 15; len++) offs[len + 1] = offs[len] + count[len];
  for (let i = 0; i < n; i++) if (lengths[i] !== 0) symbol[offs[lengths[i]]++] = i;
  return { count, symbol };
}

let fixedTables = null;
function getFixedTables() {
  if (fixedTables) return fixedTables;
  const lit = new Uint8Array(288);
  for (let i = 0; i < 144; i++) lit[i] = 8;
  for (let i = 144; i < 256; i++) lit[i] = 9;
  for (let i = 256; i < 280; i++) lit[i] = 7;
  for (let i = 280; i < 288; i++) lit[i] = 8;
  const dist = new Uint8Array(30).fill(5);
  fixedTables = { lit: buildHuffman(lit, 288), dist: buildHuffman(dist, 30) };
  return fixedTables;
}

class BitReader {
  constructor(data, pos) {
    this.data = data;
    this.pos = pos || 0;
    this.buf = 0;
    this.cnt = 0;
  }

  bits(n) {
    while (this.cnt < n) {
      if (this.pos >= this.data.length) throw new Error('unexpected end of compressed data');
      this.buf |= this.data[this.pos++] << this.cnt;
      this.cnt += 8;
    }
    const v = n === 0 ? 0 : this.buf & ((1 << n) - 1);
    this.buf >>>= n;
    this.cnt -= n;
    return v;
  }

  decode(h) {
    let code = 0, first = 0, index = 0;
    for (let len = 1; len < 16; len++) {
      code |= this.bits(1);
      const c = h.count[len];
      if (code - c < first) return h.symbol[index + (code - first)];
      index += c;
      first += c;
      first <<= 1;
      code <<= 1;
    }
    throw new Error('invalid Huffman code');
  }

  alignToByte() {
    this.buf = 0;
    this.cnt = 0;
  }
}

class OutBuffer {
  constructor(limit) {
    this.limit = limit;
    this.buf = new Uint8Array(1024);
    this.len = 0;
  }

  _room(extra) {
    const need = this.len + extra;
    if (need > this.limit) throw new Error('decompressed data exceeds the size limit');
    if (need <= this.buf.length) return;
    let cap = this.buf.length;
    while (cap < need) cap *= 2;
    const next = new Uint8Array(cap);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }

  push(byte) {
    this._room(1);
    this.buf[this.len++] = byte;
  }

  copyBack(dist, length) {
    if (dist > this.len) throw new Error('distance reaches before the start of the output');
    this._room(length);
    for (let i = 0; i < length; i++) {
      this.buf[this.len] = this.buf[this.len - dist];
      this.len++;
    }
  }

  append(src, from, to) {
    this._room(to - from);
    this.buf.set(src.subarray(from, to), this.len);
    this.len += to - from;
  }

  result() { return this.buf.slice(0, this.len); }
}

function inflateCodes(br, out, lit, dist) {
  for (;;) {
    const sym = br.decode(lit);
    if (sym < 256) out.push(sym);
    else if (sym === 256) return;
    else {
      const li = sym - 257;
      if (li >= 29) throw new Error('invalid length symbol');
      const length = LEN_BASE[li] + br.bits(LEN_EXTRA[li]);
      const ds = br.decode(dist);
      if (ds >= 30) throw new Error('invalid distance symbol');
      out.copyBack(DIST_BASE[ds] + br.bits(DIST_EXTRA[ds]), length);
    }
  }
}

function readDynamicTables(br) {
  const nlen = br.bits(5) + 257;
  const ndist = br.bits(5) + 1;
  const ncode = br.bits(4) + 4;
  if (nlen > 286 || ndist > 30) throw new Error('too many length or distance codes');
  const cl = new Uint8Array(19);
  for (let i = 0; i < ncode; i++) cl[CL_ORDER[i]] = br.bits(3);
  const clTable = buildHuffman(cl, 19);
  const lengths = new Uint8Array(nlen + ndist);
  let i = 0;
  while (i < nlen + ndist) {
    const sym = br.decode(clTable);
    if (sym < 16) { lengths[i++] = sym; continue; }
    let prev = 0, rep;
    if (sym === 16) {
      if (i === 0) throw new Error('repeat with no previous code length');
      prev = lengths[i - 1];
      rep = 3 + br.bits(2);
    } else if (sym === 17) rep = 3 + br.bits(3);
    else rep = 11 + br.bits(7);
    if (i + rep > nlen + ndist) throw new Error('code length repeat overflows the table');
    while (rep--) lengths[i++] = prev;
  }
  if (lengths[256] === 0) throw new Error('missing end-of-block code');
  return {
    lit: buildHuffman(lengths.subarray(0, nlen), nlen),
    dist: buildHuffman(lengths.subarray(nlen), ndist)
  };
}

/**
 * Inflate a raw deflate stream starting at `start`. Returns { data, end } where end is the
 * index of the first byte after the stream. Throws Error on malformed input.
 */
function inflateRaw(bytes, start, maxOutput) {
  const br = new BitReader(bytes, start || 0);
  const out = new OutBuffer(maxOutput === undefined ? DEFAULT_MAX_OUTPUT : maxOutput);
  let last;
  do {
    last = br.bits(1);
    const type = br.bits(2);
    if (type === 0) {
      br.alignToByte();
      if (br.pos + 4 > bytes.length) throw new Error('truncated stored block header');
      const len = bytes[br.pos] | (bytes[br.pos + 1] << 8);
      const nlen = bytes[br.pos + 2] | (bytes[br.pos + 3] << 8);
      if ((len ^ 0xffff) !== nlen) throw new Error('stored block length check failed');
      br.pos += 4;
      if (br.pos + len > bytes.length) throw new Error('truncated stored block');
      out.append(bytes, br.pos, br.pos + len);
      br.pos += len;
    } else if (type === 1) {
      const t = getFixedTables();
      inflateCodes(br, out, t.lit, t.dist);
    } else if (type === 2) {
      const t = readDynamicTables(br);
      inflateCodes(br, out, t.lit, t.dist);
    } else throw new Error('invalid deflate block type 3');
  } while (!last);
  return { data: out.result(), end: br.pos };
}

/** Decompress a zlib stream. Never throws: returns { ok, data, error, adlerOk, header }. */
function zlibDecompress(bytes, options) {
  const maxOutput = options && options.maxOutput !== undefined ? options.maxOutput : DEFAULT_MAX_OUTPUT;
  const res = { ok: false, data: new Uint8Array(0), error: null, adlerOk: null, header: null };
  if (bytes.length < 2) { res.error = 'zlib stream shorter than its 2 byte header'; return res; }
  const cmf = bytes[0], flg = bytes[1];
  res.header = { method: cmf & 15, windowBits: (cmf >> 4) + 8, dict: !!(flg & 32), level: flg >> 6 };
  if (res.header.method !== 8) { res.error = 'unsupported zlib compression method ' + res.header.method; return res; }
  if (res.header.windowBits > 15) { res.error = 'invalid zlib window size'; return res; }
  if (((cmf << 8) | flg) % 31 !== 0) { res.error = 'zlib header check bits are wrong'; return res; }
  if (res.header.dict) { res.error = 'preset dictionaries are not allowed in PNG'; return res; }
  let inflated;
  try {
    inflated = inflateRaw(bytes, 2, maxOutput);
  } catch (e) {
    res.error = e.message;
    return res;
  }
  res.data = inflated.data;
  if (inflated.end + 4 > bytes.length) {
    res.error = 'zlib stream is missing its Adler-32 trailer';
    return res;
  }
  const e = inflated.end;
  const stored = ((bytes[e] << 24) | (bytes[e + 1] << 16) | (bytes[e + 2] << 8) | bytes[e + 3]) >>> 0;
  res.adlerOk = stored === adler32(inflated.data);
  res.ok = true;
  if (!res.adlerOk) res.error = 'Adler-32 checksum mismatch';
  return res;
}

/* ---------- PNG chunk parser ---------- */

function readU32(bytes, offset) {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function hex32(n) {
  return '0x' + ('00000000' + (n >>> 0).toString(16)).slice(-8);
}

function latin1(bytes, start, end) {
  let s = '';
  for (let i = start; i < end; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

/** Decode the 13 byte IHDR payload. Returns { ok, ... , errors[] }. */
function decodeIhdr(data) {
  const errors = [];
  if (data.length !== 13) {
    return { ok: false, errors: ['IHDR must be 13 bytes, found ' + data.length] };
  }
  const h = {
    width: readU32(data, 0),
    height: readU32(data, 4),
    bitDepth: data[8],
    colourType: data[9],
    compression: data[10],
    filterMethod: data[11],
    interlace: data[12]
  };
  const ct = COLOUR_TYPES[h.colourType];
  if (h.width === 0 || h.height === 0) errors.push('width and height must be greater than zero');
  if (h.width > MAX_DIMENSION || h.height > MAX_DIMENSION) errors.push('dimension exceeds 2^31 - 1');
  if (!ct) errors.push('unknown colour type ' + h.colourType);
  else if (ct.depths.indexOf(h.bitDepth) === -1) {
    errors.push('bit depth ' + h.bitDepth + ' is not allowed for colour type ' + h.colourType + ' (' + ct.name + ')');
  }
  if (h.compression !== 0) errors.push('unknown compression method ' + h.compression);
  if (h.filterMethod !== 0) errors.push('unknown filter method ' + h.filterMethod);
  if (h.interlace !== 0 && h.interlace !== 1) errors.push('unknown interlace method ' + h.interlace);
  h.colourTypeName = ct ? ct.name : 'Unknown';
  h.channels = ct ? ct.channels : 0;
  h.interlaceName = h.interlace === 1 ? 'Adam7' : h.interlace === 0 ? 'None' : 'Unknown';
  h.ok = errors.length === 0;
  h.errors = errors;
  return h;
}

function isTypeName(bytes, offset) {
  for (let i = 0; i < 4; i++) {
    const c = bytes[offset + i];
    if (!((c >= 65 && c <= 90) || (c >= 97 && c <= 122))) return false;
  }
  return true;
}

/** True when bytes at `pos` hold a whole chunk: four letter type and a length that fits the file. */
function looksLikeChunk(bytes, pos) {
  if (pos + 12 > bytes.length || !isTypeName(bytes, pos + 4)) return false;
  return pos + 12 + readU32(bytes, pos) <= bytes.length;
}

/**
 * Parse the signature and every chunk of a PNG file. Never throws.
 * Each chunk: { index, offset, length, type, dataOffset, crcOffset, crcStored, crcComputed,
 * crcOk, critical, truncated, validType }. Structural problems land in `issues`
 * as { level: 'error' | 'warning', message }.
 */
function parsePng(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || 0);
  const issues = [];
  const result = {
    size: bytes.length, signatureOk: false, chunks: [], issues, ihdr: null,
    palette: null, text: [], hasIend: false, trailingBytes: 0
  };
  const fail = m => issues.push({ level: 'error', message: m });
  const warn = m => issues.push({ level: 'warning', message: m });

  if (bytes.length < 8) {
    fail('File is ' + bytes.length + ' bytes: too short to hold the 8 byte PNG signature');
    return result;
  }
  result.signatureOk = PNG_SIGNATURE.every((b, i) => bytes[i] === b);
  if (!result.signatureOk) {
    fail('Bad PNG signature: this is not a PNG file (first 8 bytes do not match 89 50 4E 47 0D 0A 1A 0A)');
    return result;
  }

  let pos = 8;
  while (pos < bytes.length) {
    if (pos + 8 > bytes.length) {
      fail('Truncated file: ' + (bytes.length - pos) + ' stray byte(s) at offset ' + pos + ' cannot hold a chunk header');
      break;
    }
    const length = readU32(bytes, pos);
    const validType = isTypeName(bytes, pos + 4);
    const type = latin1(bytes, pos + 4, pos + 8);
    const chunk = {
      index: result.chunks.length, offset: pos, length, type, dataOffset: pos + 8,
      crcOffset: pos + 8 + length, crcStored: null, crcComputed: null, crcOk: false,
      critical: validType && (bytes[pos + 4] & 0x20) === 0, truncated: false, validType
    };
    result.chunks.push(chunk);
    if (!validType) warn('Chunk ' + chunk.index + ' at offset ' + pos + ' has a type that is not four ASCII letters');
    if (length > MAX_DIMENSION) {
      chunk.truncated = true;
      fail('Chunk ' + type + ' at offset ' + pos + ' declares an illegal length of ' + length);
      break;
    }
    if (chunk.crcOffset + 4 > bytes.length) {
      chunk.truncated = true;
      fail('Truncated file: chunk ' + type + ' at offset ' + pos + ' needs ' + (length + 12) + ' bytes but only ' + (bytes.length - pos) + ' remain');
      break;
    }
    chunk.crcStored = readU32(bytes, chunk.crcOffset);
    chunk.crcComputed = crc32(bytes, pos + 4, chunk.crcOffset);
    chunk.crcOk = chunk.crcStored === chunk.crcComputed;
    if (!chunk.crcOk) {
      fail('CRC-32 mismatch in ' + type + ' chunk at offset ' + pos + ': stored ' + hex32(chunk.crcStored) + ', computed ' + hex32(chunk.crcComputed));
    }
    pos = chunk.crcOffset + 4;
    if (type === 'IEND') {
      result.hasIend = true;
      if (pos < bytes.length && !looksLikeChunk(bytes, pos)) {
        result.trailingBytes = bytes.length - pos;
        warn(result.trailingBytes + ' byte(s) of trailing data after IEND');
        break;
      }
    }
  }

  checkStructure(bytes, result, fail, warn);
  return result;
}

function checkStructure(bytes, png, fail, warn) {
  const chunks = png.chunks;
  if (chunks.length === 0) { fail('Missing IHDR chunk: no chunks follow the signature'); return; }
  const complete = c => !c.truncated;
  const ihdrs = chunks.filter(c => c.type === 'IHDR');
  if (chunks[0].type !== 'IHDR') fail('Wrong chunk order: the first chunk is ' + chunks[0].type + ', but IHDR must come first');
  if (ihdrs.length > 1) fail('Wrong chunk order: ' + ihdrs.length + ' IHDR chunks found, exactly one is allowed');
  if (ihdrs.length > 0 && complete(ihdrs[0])) {
    const data = bytes.subarray(ihdrs[0].dataOffset, ihdrs[0].dataOffset + ihdrs[0].length);
    png.ihdr = decodeIhdr(data);
    if (!png.ihdr.ok) png.ihdr.errors.forEach(m => fail('IHDR: ' + m));
  } else if (ihdrs.length === 0) fail('Missing IHDR chunk');

  const firstIdat = chunks.findIndex(c => c.type === 'IDAT');
  const plteIdx = chunks.map((c, i) => (c.type === 'PLTE' ? i : -1)).filter(i => i >= 0);
  if (plteIdx.length > 1) fail('Wrong chunk order: more than one PLTE chunk');
  const ct = png.ihdr && png.ihdr.ok ? png.ihdr.colourType : -1;
  if (plteIdx.length > 0) {
    const c = chunks[plteIdx[0]];
    if (firstIdat !== -1 && plteIdx[0] > firstIdat) fail('Wrong chunk order: PLTE must come before the first IDAT');
    if (ct === 0 || ct === 4) fail('PLTE is not allowed for colour type ' + ct);
    if (complete(c)) {
      if (c.length % 3 !== 0 || c.length === 0 || c.length > 768) fail('PLTE length ' + c.length + ' is not a multiple of 3 between 3 and 768');
      else {
        const entries = [];
        for (let i = 0; i < c.length; i += 3) {
          entries.push([bytes[c.dataOffset + i], bytes[c.dataOffset + i + 1], bytes[c.dataOffset + i + 2]]);
        }
        png.palette = entries;
        if (png.ihdr && png.ihdr.ok && ct === 3 && entries.length > (1 << png.ihdr.bitDepth)) {
          fail('PLTE has ' + entries.length + ' entries, more than bit depth ' + png.ihdr.bitDepth + ' can index');
        }
      }
    }
  } else if (ct === 3) fail('Missing PLTE chunk, which is required for indexed colour');

  if (firstIdat === -1) {
    if (png.hasIend || chunks.every(complete)) fail('Missing IDAT chunk: the file holds no pixel data');
  } else {
    let lastIdat = firstIdat;
    chunks.forEach((c, i) => { if (c.type === 'IDAT') lastIdat = i; });
    for (let i = firstIdat; i <= lastIdat; i++) {
      if (chunks[i].type !== 'IDAT') { fail('Wrong chunk order: IDAT chunks must be consecutive, found ' + chunks[i].type + ' between them'); break; }
    }
  }

  if (!png.hasIend) {
    if (chunks.every(complete)) fail('Missing IEND chunk');
  } else if (chunks[chunks.length - 1].type !== 'IEND') fail('Wrong chunk order: IEND must be the last chunk');
  chunks.forEach((c, i) => {
    if (c.type === 'IEND' && c.length !== 0) fail('IEND must be empty, found ' + c.length + ' byte(s)');
    if (c.type === 'IEND' && i !== chunks.length - 1) fail('Wrong chunk order: data after IEND');
    if (c.type === 'tEXt' && complete(c)) {
      let z = c.dataOffset;
      const end = c.dataOffset + c.length;
      while (z < end && bytes[z] !== 0) z++;
      if (z >= end || z === c.dataOffset) warn('tEXt chunk at offset ' + c.offset + ' has no valid keyword');
      else png.text.push({ keyword: latin1(bytes, c.dataOffset, z), value: latin1(bytes, z + 1, end), offset: c.offset });
    }
    if (c.validType && c.critical && ['IHDR', 'PLTE', 'IDAT', 'IEND'].indexOf(c.type) === -1) {
      warn('Unknown critical chunk ' + c.type + ' at offset ' + c.offset);
    }
  });
}

/** Concatenate the data of every complete IDAT chunk, in file order. */
function concatIdat(bytes, png) {
  const parts = png.chunks.filter(c => c.type === 'IDAT' && !c.truncated);
  const total = parts.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  parts.forEach(c => { out.set(bytes.subarray(c.dataOffset, c.dataOffset + c.length), at); at += c.length; });
  return out;
}

/* ---------- Scanline filters ---------- */

/** The Paeth predictor from the PNG specification, with its exact tie-break order a, b, c. */
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** Bytes per complete pixel, rounded up to 1 (the filter "bpp"). */
function bytesPerPixel(colourType, bitDepth) {
  const ct = COLOUR_TYPES[colourType];
  return Math.max(1, Math.ceil((ct.channels * bitDepth) / 8));
}

/** Bytes in one scanline for a given pixel width, excluding the filter byte. */
function rowBytesFor(width, colourType, bitDepth) {
  return Math.ceil((width * COLOUR_TYPES[colourType].channels * bitDepth) / 8);
}

const ADAM7 = [
  { xs: 0, ys: 0, dx: 8, dy: 8 }, { xs: 4, ys: 0, dx: 8, dy: 8 }, { xs: 0, ys: 4, dx: 4, dy: 8 },
  { xs: 2, ys: 0, dx: 4, dy: 4 }, { xs: 0, ys: 2, dx: 2, dy: 4 }, { xs: 1, ys: 0, dx: 2, dy: 2 },
  { xs: 0, ys: 1, dx: 1, dy: 2 }
];

/** Pass layout: [{ pass, width, height, rowBytes }] in file order. Empty Adam7 passes are omitted. */
function passLayout(ihdr) {
  const mk = (pass, w, h) => ({ pass, width: w, height: h, rowBytes: rowBytesFor(w, ihdr.colourType, ihdr.bitDepth) });
  if (ihdr.interlace !== 1) return [mk(0, ihdr.width, ihdr.height)];
  const list = [];
  ADAM7.forEach((p, i) => {
    const w = ihdr.width > p.xs ? Math.ceil((ihdr.width - p.xs) / p.dx) : 0;
    const h = ihdr.height > p.ys ? Math.ceil((ihdr.height - p.ys) / p.dy) : 0;
    if (w > 0 && h > 0) list.push(mk(i + 1, w, h));
  });
  return list;
}

/** Total inflated byte count a valid IDAT stream must have for this IHDR. */
function expectedRawLength(ihdr) {
  return passLayout(ihdr).reduce((n, p) => n + p.height * (p.rowBytes + 1), 0);
}

/**
 * Reverse the PNG filters. `raw` is the inflated IDAT stream. Returns
 * { ok, error, pixels, rows, passes, counts } where rows[i] = { index, pass, filter, name, offset }
 * and pixels holds the reconstructed scanline bytes (without filter bytes), pass after pass.
 */
function unfilterScanlines(raw, ihdr) {
  const passes = passLayout(ihdr);
  const bpp = bytesPerPixel(ihdr.colourType, ihdr.bitDepth);
  const totalRows = passes.reduce((n, p) => n + p.height, 0);
  const totalBytes = passes.reduce((n, p) => n + p.height * p.rowBytes, 0);
  const safePixelBytes = Number.isSafeInteger(totalBytes) ? Math.min(totalBytes, Math.max(0, raw.length)) : Math.max(0, raw.length);
  const res = { ok: false, error: null, pixels: new Uint8Array(safePixelBytes), rows: [], passes, counts: [0, 0, 0, 0, 0], bpp };
  let rp = 0, wp = 0, rowIndex = 0;
  for (const pass of passes) {
    let prior = null;
    pass.pixelOffset = wp;
    for (let y = 0; y < pass.height; y++, rowIndex++) {
      if (rp + 1 + pass.rowBytes > raw.length) {
        res.error = 'Inflated data ends inside scanline ' + rowIndex + ' (' + raw.length + ' bytes, ' + totalRows + ' scanlines need ' + (totalRows + totalBytes) + ')';
        return res;
      }
      const filter = raw[rp];
      if (filter > 4) {
        res.error = 'Scanline ' + rowIndex + ' has invalid filter type ' + filter;
        return res;
      }
      res.rows.push({ index: rowIndex, pass: pass.pass, filter, name: FILTER_NAMES[filter], offset: wp });
      res.counts[filter]++;
      const cur = res.pixels.subarray(wp, wp + pass.rowBytes);
      for (let i = 0; i < pass.rowBytes; i++) {
        const x = raw[rp + 1 + i];
        const a = i >= bpp ? cur[i - bpp] : 0;
        const b = prior ? prior[i] : 0;
        const c = prior && i >= bpp ? prior[i - bpp] : 0;
        let v;
        switch (filter) {
          case 0: v = x; break;
          case 1: v = x + a; break;
          case 2: v = x + b; break;
          case 3: v = x + ((a + b) >> 1); break;
          default: v = x + paethPredictor(a, b, c);
        }
        cur[i] = v & 255;
      }
      prior = cur;
      rp += 1 + pass.rowBytes;
      wp += pass.rowBytes;
    }
  }
  res.ok = true;
  if (rp !== raw.length) res.extraBytes = raw.length - rp;
  return res;
}

/* ---------- Whole-file inspection ---------- */

/** Parse, inflate and unfilter a PNG. Never throws. */
function inspectPng(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || 0);
  const png = parsePng(bytes);
  const out = { png, zlib: null, scan: null, issues: png.issues.slice(), crcFailures: png.chunks.filter(c => !c.truncated && !c.crcOk).length };
  const idatChunks = png.chunks.filter(c => c.type === 'IDAT' && !c.truncated);
  if (!png.ihdr || !png.ihdr.ok || idatChunks.length === 0) return out;
  const expected = expectedRawLength(png.ihdr);
  const stream = concatIdat(bytes, png);
  const safeMaxOutput = Math.min(
    Number.isFinite(expected) ? expected + 1024 : 4 * 1024 * 1024,
    Math.max(4 * 1024 * 1024, stream.length * 1032)
  );
  const z = zlibDecompress(stream, { maxOutput: safeMaxOutput });
  out.zlib = {
    ok: z.ok, error: z.error, adlerOk: z.adlerOk, header: z.header,
    compressedLength: stream.length, rawLength: z.data.length, expectedLength: expected
  };
  if (z.error) out.issues.push({ level: 'error', message: 'IDAT zlib stream: ' + z.error });
  if (z.ok || z.data.length > 0) {
    out.scan = unfilterScanlines(z.data, png.ihdr);
    if (out.scan.error) out.issues.push({ level: 'error', message: out.scan.error });
    else if (out.scan.extraBytes) {
      out.issues.push({ level: 'warning', message: out.scan.extraBytes + ' extra byte(s) after the last scanline' });
    }
  }
  return out;
}

/* ---------- PNG writer used for samples (stored deflate, no compression) ---------- */

function deflateStored(data) {
  const blocks = Math.max(1, Math.ceil(data.length / 65535));
  const out = new Uint8Array(2 + data.length + blocks * 5 + 4);
  let p = 0;
  out[p++] = 0x78;
  out[p++] = 0x01;
  for (let b = 0; b < blocks; b++) {
    const from = b * 65535;
    const len = Math.min(65535, data.length - from);
    out[p++] = b === blocks - 1 ? 1 : 0;
    out[p++] = len & 255; out[p++] = len >> 8;
    out[p++] = (~len) & 255; out[p++] = ((~len) >> 8) & 255;
    out.set(data.subarray(from, from + len), p);
    p += len;
  }
  const ad = adler32(data);
  out[p++] = ad >>> 24; out[p++] = (ad >>> 16) & 255; out[p++] = (ad >>> 8) & 255; out[p++] = ad & 255;
  return out;
}

function buildChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  out[0] = data.length >>> 24; out[1] = (data.length >>> 16) & 255; out[2] = (data.length >>> 8) & 255; out[3] = data.length & 255;
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const c = crc32(out, 4, 8 + data.length);
  const e = 8 + data.length;
  out[e] = c >>> 24; out[e + 1] = (c >>> 16) & 255; out[e + 2] = (c >>> 8) & 255; out[e + 3] = c & 255;
  return out;
}

function joinBytes(list) {
  const out = new Uint8Array(list.reduce((n, a) => n + a.length, 0));
  let at = 0;
  list.forEach(a => { out.set(a, at); at += a.length; });
  return out;
}

/**
 * Build a small non-interlaced 8 bit RGB PNG whose rows cycle through the five filters.
 * Used for the built-in sample; the pixel pattern is a deterministic gradient.
 */
function buildSamplePng(options) {
  const w = 24, h = 15, bpp = 3, rb = w * bpp;
  const ihdr = new Uint8Array(13);
  ihdr[3] = w; ihdr[7] = h; ihdr[8] = 8; ihdr[9] = 2;
  const rows = [];
  let prior = new Uint8Array(rb);
  for (let y = 0; y < h; y++) {
    const cur = new Uint8Array(rb);
    for (let x = 0; x < w; x++) {
      cur[x * 3] = Math.round((x * 255) / (w - 1));
      cur[x * 3 + 1] = Math.round((y * 255) / (h - 1));
      cur[x * 3 + 2] = (x + y) % 2 ? 200 : 60;
    }
    const f = y % 5;
    const line = new Uint8Array(rb + 1);
    line[0] = f;
    for (let i = 0; i < rb; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prior[i], c = i >= bpp ? prior[i - bpp] : 0;
      const pred = [0, a, b, (a + b) >> 1, paethPredictor(a, b, c)][f];
      line[i + 1] = (cur[i] - pred) & 255;
    }
    rows.push(line);
    prior = cur;
  }
  const text = 'Comment\0Built by the ArcadeVerse PNG chunk inspector sample';
  const textBytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) textBytes[i] = text.charCodeAt(i);
  const png = joinBytes([
    Uint8Array.from(PNG_SIGNATURE),
    buildChunk('IHDR', ihdr),
    buildChunk('tEXt', textBytes),
    buildChunk('IDAT', deflateStored(joinBytes(rows))),
    buildChunk('IEND', new Uint8Array(0))
  ]);
  if (options && options.corruptCrc) {
    const idat = png.length - 12 - 4;
    png[idat] ^= 0x01;
  }
  return png;
}

/* ---------- UI ---------- */

const MAX_FILE_BYTES = 20 * 1024 * 1024;

class PngChunkInspector {
  constructor(target) {
    if (typeof document === 'undefined') return;
    this._container = typeof target === 'string' ? document.getElementById(target) : target;
    if (!this._container) return;
    this._build();
    this.load(buildSamplePng(), 'sample.png');
  }

  static mount(target) {
    return new PngChunkInspector(target || 'png-chunk-inspector');
  }

  _el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  _build() {
    const root = this._container;
    root.classList.add('pci-root');
    root.textContent = '';
    if (!root.id) root.id = 'png-chunk-inspector';
    root.append(this._el('h2', 'pci-title', 'PNG Chunk and IDAT Filter Inspector'));

    const drop = this._el('div', 'pci-drop');
    const label = this._el('label', 'pci-label', 'PNG file');
    this._fileEl = this._el('input', 'pci-file');
    this._fileEl.type = 'file';
    this._fileEl.accept = 'image/png,.png';
    this._fileEl.id = root.id + '-file';
    label.htmlFor = this._fileEl.id;
    const hint = this._el('p', 'pci-hint', 'Choose a PNG or drop one here. Nothing is uploaded; the file is parsed in this page.');
    this._fileEl.setAttribute('aria-describedby', root.id + '-hint');
    hint.id = root.id + '-hint';
    drop.append(label, this._fileEl, hint);
    root.append(drop);

    const actions = this._el('div', 'pci-actions');
    this._sampleBtn = this._el('button', 'pci-btn pci-btn-quiet', 'Load sample');
    this._badBtn = this._el('button', 'pci-btn pci-btn-quiet', 'Load sample with corrupted CRC');
    this._sampleBtn.type = 'button';
    this._badBtn.type = 'button';
    actions.append(this._sampleBtn, this._badBtn);
    root.append(actions);

    this._statusEl = this._el('p', 'pci-status');
    this._statusEl.setAttribute('role', 'status');
    this._statusEl.setAttribute('aria-live', 'polite');
    root.append(this._statusEl);

    root.append(this._el('h3', 'pci-sub', 'Header (IHDR)'));
    this._headerEl = this._el('dl', 'pci-results');
    root.append(this._headerEl);

    root.append(this._el('h3', 'pci-sub', 'Chunks'));
    this._chunksEl = this._el('ol', 'pci-chunks');
    this._chunksEl.setAttribute('aria-label', 'PNG chunks in file order');
    root.append(this._chunksEl);

    this._extraEl = this._el('div', 'pci-extra');
    root.append(this._extraEl);

    root.append(this._el('h3', 'pci-sub', 'Scanline filters'));
    this._filterEl = this._el('div', 'pci-filters');
    root.append(this._filterEl);
    this._rowsEl = this._el('ol', 'pci-rows');
    this._rowsEl.setAttribute('aria-label', 'Filter type of each scanline');
    this._rowsEl.tabIndex = 0;
    root.append(this._rowsEl);

    root.append(this._el('h3', 'pci-sub', 'Problems'));
    this._issuesEl = this._el('ul', 'pci-issues');
    this._issuesEl.setAttribute('role', 'status');
    this._issuesEl.setAttribute('aria-live', 'polite');
    root.append(this._issuesEl);

    this._fileEl.addEventListener('change', () => {
      const f = this._fileEl.files && this._fileEl.files[0];
      if (f) this._readFile(f);
    });
    ['dragenter', 'dragover'].forEach(n => drop.addEventListener(n, e => { e.preventDefault(); drop.classList.add('pci-drop-active'); }));
    ['dragleave', 'drop'].forEach(n => drop.addEventListener(n, e => { e.preventDefault(); drop.classList.remove('pci-drop-active'); }));
    drop.addEventListener('drop', e => {
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) this._readFile(f);
    });
    this._sampleBtn.addEventListener('click', () => this.load(buildSamplePng(), 'sample.png'));
    this._badBtn.addEventListener('click', () => this.load(buildSamplePng({ corruptCrc: true }), 'sample-corrupted-crc.png'));
  }

  _readFile(file) {
    if (file.size > MAX_FILE_BYTES) {
      this._setStatus('bad', file.name + ' is ' + Math.round(file.size / 1048576) + ' MB, over the 20 MB limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => this.load(new Uint8Array(reader.result), file.name);
    reader.onerror = () => this._setStatus('bad', 'Could not read ' + file.name + '.');
    reader.readAsArrayBuffer(file);
  }

  _setStatus(kind, text) {
    this._statusEl.className = 'pci-status pci-status-' + kind;
    this._statusEl.textContent = text;
  }

  _row(term, value) {
    const wrap = this._el('div', 'pci-row');
    wrap.append(this._el('dt', 'pci-term', term), this._el('dd', 'pci-value pci-mono', String(value)));
    return wrap;
  }

  /** Inspect and render a byte array. Returns the inspection result. */
  load(bytes, name) {
    const info = inspectPng(bytes);
    this._info = info;
    const png = info.png;
    const errors = info.issues.filter(i => i.level === 'error').length;
    const label = name || 'file';
    if (!png.signatureOk) this._setStatus('bad', label + ': not a PNG file.');
    else if (errors === 0) this._setStatus('ok', label + ': ' + png.chunks.length + ' chunks, all CRC-32 checks passed, no problems found.');
    else this._setStatus('bad', label + ': ' + png.chunks.length + ' chunks, ' + info.crcFailures + ' CRC failure(s), ' + errors + ' problem(s) found.');
    this._renderHeader(png);
    this._renderChunks(png);
    this._renderExtra(png);
    this._renderFilters(info);
    this._renderIssues(info);
    return info;
  }

  _renderHeader(png) {
    this._headerEl.textContent = '';
    const h = png.ihdr;
    if (!h) {
      this._headerEl.append(this._row('IHDR', 'not available'));
      return;
    }
    if (h.width === undefined) return this._headerEl.append(this._row('IHDR', h.errors.join('; ')));
    [
      ['Width', h.width], ['Height', h.height], ['Bit depth', h.bitDepth],
      ['Colour type', h.colourType + ' (' + h.colourTypeName + ')'],
      ['Interlace', h.interlace + ' (' + h.interlaceName + ')'],
      ['Compression / filter method', h.compression + ' / ' + h.filterMethod]
    ].forEach(r => this._headerEl.append(this._row(r[0], r[1])));
  }

  _renderChunks(png) {
    this._chunksEl.textContent = '';
    png.chunks.forEach(c => {
      const li = this._el('li', 'pci-chunk ' + (c.truncated ? 'pci-chunk-bad' : c.crcOk ? 'pci-chunk-ok' : 'pci-chunk-bad'));
      li.append(this._el('span', 'pci-chunk-type pci-mono', c.type));
      const meta = this._el('span', 'pci-chunk-meta pci-mono',
        'offset ' + c.offset + '  length ' + c.length);
      li.append(meta);
      let state;
      if (c.truncated) state = 'truncated';
      else if (c.crcOk) state = 'CRC OK ' + hex32(c.crcStored);
      else state = 'CRC BAD stored ' + hex32(c.crcStored) + ' computed ' + hex32(c.crcComputed);
      li.append(this._el('span', 'pci-chip ' + (!c.truncated && c.crcOk ? 'pci-chip-ok' : 'pci-chip-bad'), state));
      this._chunksEl.append(li);
    });
    if (png.chunks.length === 0) this._chunksEl.append(this._el('li', 'pci-empty', 'No chunks were read.'));
  }

  _renderExtra(png) {
    this._extraEl.textContent = '';
    if (png.palette) {
      this._extraEl.append(this._el('h4', 'pci-minor', 'Palette (' + png.palette.length + ' entries)'));
      const sw = this._el('div', 'pci-swatches');
      png.palette.slice(0, 256).forEach((c, i) => {
        const s = this._el('span', 'pci-swatch');
        s.style.backgroundColor = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
        s.title = i + ': rgb(' + c.join(', ') + ')';
        sw.append(s);
      });
      this._extraEl.append(sw);
    }
    if (png.text.length) {
      this._extraEl.append(this._el('h4', 'pci-minor', 'Text (tEXt)'));
      const dl = this._el('dl', 'pci-results');
      png.text.forEach(t => dl.append(this._row(t.keyword, t.value)));
      this._extraEl.append(dl);
    }
  }

  _renderFilters(info) {
    this._filterEl.textContent = '';
    this._rowsEl.textContent = '';
    const scan = info.scan;
    if (!scan) {
      this._filterEl.append(this._el('p', 'pci-empty', 'Scanline filters are shown once a valid IHDR and IDAT stream are present.'));
      return;
    }
    const z = info.zlib;
    this._filterEl.append(this._el('p', 'pci-zline pci-mono',
      'zlib: ' + z.compressedLength + ' bytes compressed, ' + z.rawLength + ' inflated (expected ' + z.expectedLength + ')' +
      (z.adlerOk === null ? '' : z.adlerOk ? ', Adler-32 OK' : ', Adler-32 BAD')));
    const total = scan.rows.length || 1;
    FILTER_NAMES.forEach((name, i) => {
      const line = this._el('div', 'pci-bar-line');
      line.append(this._el('span', 'pci-bar-name', i + ' ' + name));
      const track = this._el('span', 'pci-bar-track');
      const fill = this._el('span', 'pci-bar-fill');
      fill.style.width = Math.round((scan.counts[i] / total) * 100) + '%';
      track.append(fill);
      line.append(track, this._el('span', 'pci-bar-count pci-mono', String(scan.counts[i])));
      this._filterEl.append(line);
    });
    const shown = scan.rows.slice(0, 200);
    shown.forEach(r => {
      const li = this._el('li', 'pci-rowitem pci-mono', 'scanline ' + r.index + (scan.passes.length > 1 ? ' (pass ' + r.pass + ')' : '') + ': ' + r.filter + ' ' + r.name);
      this._rowsEl.append(li);
    });
    if (scan.rows.length > shown.length) {
      this._rowsEl.append(this._el('li', 'pci-empty', '... and ' + (scan.rows.length - shown.length) + ' more scanlines'));
    }
  }

  _renderIssues(info) {
    this._issuesEl.textContent = '';
    if (info.issues.length === 0) {
      this._issuesEl.append(this._el('li', 'pci-issue pci-issue-ok', 'No problems found.'));
      return;
    }
    info.issues.forEach(i => this._issuesEl.append(this._el('li', 'pci-issue pci-issue-' + i.level, i.level + ': ' + i.message)));
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PNG_SIGNATURE, FILTER_NAMES, crc32, adler32, inflateRaw, zlibDecompress, parsePng, decodeIhdr,
    concatIdat, paethPredictor, bytesPerPixel, rowBytesFor, passLayout, expectedRawLength,
    unfilterScanlines, inspectPng, buildChunk, deflateStored, buildSamplePng, PngChunkInspector
  };
}
if (typeof window !== 'undefined') {
  window.PngChunkInspector = PngChunkInspector;
  window.PngChunks = { crc32, parsePng, inspectPng, unfilterScanlines, paethPredictor, zlibDecompress };
}

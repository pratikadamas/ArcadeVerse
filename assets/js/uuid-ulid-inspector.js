/**
 * uuid-ulid-inspector.js
 * UUID v4, RFC 9562 UUID v7 and monotonic ULID generators and decoders with
 * colour-coded timestamp, version, variant and random bitfields.
 * Clock and random source are injectable so every result is reproducible.
 * Pure Vanilla JS / CSS3 - zero external libs, zero emojis.
 *
 * Layouts (128 bits, MSB first):
 *   UUID v4 : random_a(48) | ver=0100(4) | random_b(12) | var=10(2) | random_c(62)
 *   UUID v7 : unix_ts_ms(48) | ver=0111(4) | rand_a(12) | var=10(2) | rand_b(62)
 *   ULID    : timestamp_ms(48) | randomness(80), written as 26 Crockford Base32 chars
 */

'use strict';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const MASK_48 = (1n << 48n) - 1n;
const MASK_62 = (1n << 62n) - 1n;
const MASK_74 = (1n << 74n) - 1n;
const MASK_80 = (1n << 80n) - 1n;
const MASK_128 = (1n << 128n) - 1n;

/* ---------- sources ---------- */

/** Default random source: returns n random bytes from the platform CSPRNG. */
function defaultRandom(n) {
  const out = new Uint8Array(n);
  globalThis.crypto.getRandomValues(out);
  return out;
}

function defaultClock() {
  return Date.now();
}

function bytesToBigInt(bytes) {
  let v = 0n;
  for (let i = 0; i < bytes.length; i++) v = (v << 8n) | BigInt(bytes[i] & 0xff);
  return v;
}

function randomBits(random, bits) {
  const nBytes = Math.ceil(bits / 8);
  const bytes = random(nBytes);
  if (!bytes || bytes.length < nBytes) throw new RangeError('random source returned too few bytes');
  return bytesToBigInt(bytes.subarray ? bytes.subarray(0, nBytes) : bytes.slice(0, nBytes))
    & ((1n << BigInt(bits)) - 1n);
}

function checkTimestamp(ms) {
  if (!Number.isInteger(ms) || ms < 0 || BigInt(ms) > MASK_48) {
    throw new RangeError('timestamp must be an integer in 0..2^48-1 milliseconds');
  }
  return BigInt(ms);
}

/* ---------- UUID ---------- */

function uuidFromBigInt(v) {
  const h = (v & MASK_128).toString(16).padStart(32, '0');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' +
    h.slice(16, 20) + '-' + h.slice(20);
}

/** UUID v4: 122 random bits, version nibble 0100, variant bits 10. */
function generateUuidV4(opts) {
  const random = (opts && opts.random) || defaultRandom;
  let v = randomBits(random, 128);
  v &= ~(0xfn << 76n);
  v |= 4n << 76n;
  v &= ~(3n << 62n);
  v |= 2n << 62n;
  return uuidFromBigInt(v);
}

/** Assemble a UUID v7 from a timestamp and a 74-bit random value (rand_a:rand_b). */
function buildUuidV7(ms, rand74) {
  const randA = (rand74 >> 62n) & 0xfffn;
  const randB = rand74 & MASK_62;
  return uuidFromBigInt((checkTimestamp(ms) << 80n) | (7n << 76n) | (randA << 64n) | (2n << 62n) | randB);
}

/** Assemble a ULID from a timestamp and an 80-bit random value. */
function buildUlid(ms, rand80) {
  return encodeUlidTime(ms) + encodeUlidRandom(rand80);
}

/**
 * Shared monotonic state: within one millisecond (or if the clock steps back)
 * the random part is incremented by one, so output is strictly increasing.
 * If the increment would overflow the random width, the timestamp is advanced
 * by 1 ms with fresh randomness instead of wrapping or failing.
 */
function createMonotonic(bits, build, opts) {
  const clock = (opts && opts.clock) || defaultClock;
  const random = (opts && opts.random) || defaultRandom;
  const mask = (1n << BigInt(bits)) - 1n;
  let lastMs = -1;
  let lastRand = 0n;
  return function next() {
    let ms = clock();
    let rand;
    if (ms > lastMs) {
      rand = randomBits(random, bits);
    } else {
      ms = lastMs;
      if (lastRand === mask) {
        ms = lastMs + 1;
        rand = randomBits(random, bits);
      } else {
        rand = lastRand + 1n;
      }
    }
    const out = build(ms, rand);
    lastMs = ms;
    lastRand = rand;
    return out;
  };
}

function createUuidV7Generator(opts) {
  return createMonotonic(74, buildUuidV7, opts);
}

function createUlidGenerator(opts) {
  return createMonotonic(80, buildUlid, opts);
}

/* ---------- ULID codec ---------- */

function encodeUlidTime(ms) {
  let t = checkTimestamp(ms);
  let s = '';
  for (let i = 0; i < 10; i++) {
    s = CROCKFORD[Number(t & 31n)] + s;
    t >>= 5n;
  }
  return s;
}

function encodeUlidRandom(rand80) {
  let r = rand80 & MASK_80;
  let s = '';
  for (let i = 0; i < 16; i++) {
    s = CROCKFORD[Number(r & 31n)] + s;
    r >>= 5n;
  }
  return s;
}

/** Decode a 26-char ULID. Throws RangeError on bad length, alphabet or overflow. */
function decodeUlid(text) {
  const s = String(text).trim().toUpperCase();
  if (s.length !== 26) throw new RangeError('ULID must be 26 characters');
  let v = 0n;
  for (let i = 0; i < 26; i++) {
    const d = CROCKFORD.indexOf(s[i]);
    if (d < 0) throw new RangeError('invalid Crockford Base32 character "' + s[i] + '"');
    v = (v << 5n) | BigInt(d);
  }
  if (v > MASK_128) throw new RangeError('ULID overflow: first character must be 0-7');
  const ms = Number(v >> 80n);
  const rand = v & MASK_80;
  return {
    kind: 'ulid',
    text: s,
    value: v,
    timestampMs: ms,
    iso: new Date(ms).toISOString(),
    randomBits: 80,
    randomHex: rand.toString(16).padStart(20, '0'),
    randomBinary: rand.toString(2).padStart(80, '0'),
    fields: [
      { name: 'timestamp', cls: 'timestamp', bits: 48 },
      { name: 'randomness', cls: 'random', bits: 80 }
    ]
  };
}

/* ---------- UUID decoder ---------- */

function variantName(v) {
  const top3 = Number((v >> 61n) & 7n);
  if (top3 >> 1 === 2) return 'RFC 9562 (10)';
  if (top3 === 6) return 'Microsoft reserved (110)';
  if (top3 === 7) return 'Future reserved (111)';
  return 'NCS reserved (0)';
}

/** Decode a UUID string (hyphenated, plain hex, braces or urn:uuid: prefix). */
function decodeUuid(text) {
  let s = String(text).trim().toLowerCase().replace(/^urn:uuid:/, '').replace(/^\{|\}$/g, '');
  const hex = s.replace(/-/g, '');
  if (!/^[0-9a-f]{32}$/.test(hex) || (s.includes('-') && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s))) {
    throw new RangeError('not a valid UUID');
  }
  const v = BigInt('0x' + hex);
  const version = Number((v >> 76n) & 0xfn);
  const variantBits = Number((v >> 62n) & 3n);
  const out = {
    kind: 'uuid',
    text: uuidFromBigInt(v),
    value: v,
    version: version,
    variant: variantName(v),
    variantBits: variantBits,
    rfcVariant: variantBits === 2,
    timestampMs: null,
    iso: null
  };
  if (version === 7 && variantBits === 2) {
    const ms = Number(v >> 80n);
    const rand = (((v >> 64n) & 0xfffn) << 62n) | (v & MASK_62);
    out.timestampMs = ms;
    out.iso = new Date(ms).toISOString();
    out.randomBits = 74;
    out.randomHex = rand.toString(16).padStart(19, '0');
    out.randomBinary = rand.toString(2).padStart(74, '0');
    out.fields = [
      { name: 'unix_ts_ms', cls: 'timestamp', bits: 48 },
      { name: 'version', cls: 'version', bits: 4 },
      { name: 'rand_a', cls: 'random', bits: 12 },
      { name: 'variant', cls: 'variant', bits: 2 },
      { name: 'rand_b', cls: 'random', bits: 62 }
    ];
  } else if (version === 4 && variantBits === 2) {
    const rand = ((v >> 64n) & 0xfffn) << 62n | (v & MASK_62);
    const hi = (v >> 80n) & MASK_48;
    const all = (hi << 74n) | rand;
    out.randomBits = 122;
    out.randomHex = all.toString(16).padStart(31, '0');
    out.randomBinary = all.toString(2).padStart(122, '0');
    out.fields = [
      { name: 'random_a', cls: 'random', bits: 48 },
      { name: 'version', cls: 'version', bits: 4 },
      { name: 'random_b', cls: 'random', bits: 12 },
      { name: 'variant', cls: 'variant', bits: 2 },
      { name: 'random_c', cls: 'random', bits: 62 }
    ];
  } else {
    out.randomBits = 0;
    out.randomHex = '';
    out.randomBinary = '';
    out.fields = [
      { name: 'bits 127..80', cls: 'other', bits: 48 },
      { name: 'version', cls: 'version', bits: 4 },
      { name: 'bits 75..64', cls: 'other', bits: 12 },
      { name: 'variant', cls: 'variant', bits: 2 },
      { name: 'bits 61..0', cls: 'other', bits: 62 }
    ];
  }
  return out;
}

/** Decode any pasted identifier: a UUID (36/32 chars) or a ULID (26 chars). */
function inspectId(text) {
  const t = String(text).trim();
  if (!t) throw new RangeError('paste a UUID or ULID');
  const compact = t.replace(/^urn:uuid:/i, '').replace(/[{}-]/g, '');
  if (/^[0-9a-f]{32}$/i.test(compact)) return decodeUuid(t);
  if (t.length === 26) return decodeUlid(t);
  throw new RangeError('expected a UUID (32 hex digits) or a ULID (26 characters)');
}

/** 128-bit binary string of a decoded id, split into its coloured fields. */
function bitSegments(info) {
  const bin = info.value.toString(2).padStart(128, '0');
  let pos = 0;
  return info.fields.map(function (f) {
    const seg = { name: f.name, cls: f.cls, bits: f.bits, text: bin.slice(pos, pos + f.bits) };
    pos += f.bits;
    return seg;
  });
}

/* ---------- UI ---------- */

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

class UuidUlidInspector {
  constructor(containerId, opts) {
    if (typeof document === 'undefined') return;
    this._root = document.getElementById(containerId || 'uuid-ulid-inspector');
    if (!this._root) return;
    this._v7 = createUuidV7Generator(opts);
    this._ulid = createUlidGenerator(opts);
    this._opts = opts || {};
    this._build();
  }

  _build() {
    const root = this._root;
    root.textContent = '';
    root.classList.add('uui');
    root.appendChild(el('h2', 'uui-title', 'UUID and ULID Inspector'));

    const row = el('div', 'uui-row');
    const actions = [
      ['UUID v4', () => generateUuidV4(this._opts)],
      ['UUID v7', () => this._v7()],
      ['ULID', () => this._ulid()]
    ];
    actions.forEach(function (a) {
      const b = el('button', 'uui-btn', 'Generate ' + a[0]);
      b.type = 'button';
      b.addEventListener('click', function () {
        this._input.value = a[1]();
        this.decode();
      }.bind(this));
      row.appendChild(b);
    }, this);
    root.appendChild(row);

    const label = el('label', 'uui-label', 'Paste a UUID or ULID');
    label.htmlFor = 'uui-input';
    this._input = el('input', 'uui-input');
    this._input.id = 'uui-input';
    this._input.type = 'text';
    this._input.spellcheck = false;
    this._input.autocomplete = 'off';
    this._input.placeholder = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
    this._input.addEventListener('input', () => this.decode());
    this._input.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.decode(); });
    root.appendChild(label);
    root.appendChild(this._input);

    const legend = el('ul', 'uui-legend');
    [['timestamp', 'Timestamp'], ['version', 'Version'], ['variant', 'Variant'], ['random', 'Random']].forEach(function (p) {
      const li = el('li');
      li.appendChild(el('span', 'uui-swatch uui-' + p[0]));
      li.appendChild(document.createTextNode(p[1]));
      legend.appendChild(li);
    });
    root.appendChild(legend);

    this._status = el('p', 'uui-status');
    this._status.setAttribute('role', 'status');
    this._status.setAttribute('aria-live', 'polite');
    this._out = el('div', 'uui-out');
    root.appendChild(this._status);
    root.appendChild(this._out);
  }

  decode() {
    this._out.textContent = '';
    const raw = this._input.value;
    if (!raw.trim()) { this._status.textContent = ''; this._status.classList.remove('uui-error'); return null; }
    let info;
    try {
      info = inspectId(raw);
    } catch (err) {
      this._status.textContent = err.message;
      this._status.classList.add('uui-error');
      return null;
    }
    this._status.classList.remove('uui-error');
    this._status.textContent = info.kind === 'ulid'
      ? 'ULID decoded'
      : 'UUID version ' + info.version + ' decoded';
    this._render(info);
    return info;
  }

  _render(info) {
    const out = this._out;
    const segs = bitSegments(info);

    const bits = el('div', 'uui-bits');
    bits.setAttribute('aria-label', '128-bit layout');
    segs.forEach(function (s) {
      const g = el('div', 'uui-seg uui-' + s.cls);
      g.appendChild(el('span', 'uui-seg-name', s.name + ' (' + s.bits + ')'));
      g.appendChild(el('code', 'uui-seg-bits', s.text));
      bits.appendChild(g);
    });
    out.appendChild(bits);

    const rows = [['Kind', info.kind === 'ulid' ? 'ULID' : 'UUID v' + info.version], ['Canonical', info.text]];
    if (info.kind === 'uuid') {
      rows.push(['Variant', info.variant]);
      rows.push(['Version nibble', info.version.toString(2).padStart(4, '0')]);
    }
    if (info.timestampMs !== null) {
      rows.push(['Timestamp (ms)', String(info.timestampMs)]);
      rows.push(['Timestamp (UTC)', info.iso]);
    } else if (info.kind === 'uuid') {
      rows.push(['Timestamp', 'none (this UUID type carries no 48-bit ms timestamp)']);
    }
    if (info.randomBits) {
      rows.push(['Random bits (' + info.randomBits + ')', info.randomBinary]);
      rows.push(['Random hex', info.randomHex]);
    }
    const dl = el('dl', 'uui-fields');
    rows.forEach(function (r) {
      dl.appendChild(el('dt', null, r[0]));
      dl.appendChild(el('dd', null, r[1]));
    });
    out.appendChild(dl);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CROCKFORD, defaultRandom, generateUuidV4, buildUuidV7, buildUlid,
    createUuidV7Generator, createUlidGenerator, encodeUlidTime, encodeUlidRandom,
    decodeUlid, decodeUuid, inspectId, bitSegments, UuidUlidInspector
  };
}
if (typeof window !== 'undefined') {
  window.UuidUlidInspector = UuidUlidInspector;
  window.UuidUlid = { generateUuidV4, createUuidV7Generator, createUlidGenerator, decodeUlid, decodeUuid, inspectId };
  document.addEventListener('DOMContentLoaded', function () {
    if (document.getElementById('uuid-ulid-inspector')) window.uuidUlidInspector = new UuidUlidInspector('uuid-ulid-inspector');
  });
}

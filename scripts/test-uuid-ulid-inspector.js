'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  generateUuidV4, createUuidV7Generator, createUlidGenerator, buildUlid,
  encodeUlidTime, decodeUlid, decodeUuid, inspectId, bitSegments
} = require('../assets/js/uuid-ulid-inspector.js');

// Independent helpers (no code shared with the module under test).
const hexOf = (u) => u.replace(/-/g, '');
const nib = (u, i) => parseInt(hexOf(u)[i], 16);
const fixedRandom = (byte) => (n) => new Uint8Array(n).fill(byte);
const seqRandom = () => { let c = 0; return (n) => Uint8Array.from({ length: n }, () => (c++ * 37 + 11) & 0xff); };

describe('UUID v4 (RFC 9562 section 5.4)', () => {
  it('sets version nibble 4 and variant bits 10 for every sample', () => {
    for (let i = 0; i < 500; i++) {
      const u = generateUuidV4();
      assert.match(u, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });

  it('matches the layout of node:crypto.randomUUID and decodes version/variant', () => {
    const ref = crypto.randomUUID();
    const d = decodeUuid(ref);
    assert.equal(d.version, 4);
    assert.equal(d.variantBits, 2);
    assert.equal(d.randomBits, 122);
    assert.equal(d.randomBinary.length, 122);
  });

  it('is deterministic for an injected random source', () => {
    const a = generateUuidV4({ random: fixedRandom(0xff) });
    assert.equal(a, 'ffffffff-ffff-4fff-bfff-ffffffffffff');
    assert.equal(generateUuidV4({ random: fixedRandom(0) }), '00000000-0000-4000-8000-000000000000');
  });
});

describe('UUID v7 (RFC 9562 section 5.7)', () => {
  it('encodes 48-bit ms, version 7 and variant 10', () => {
    const ms = 1700000000123;
    const gen = createUuidV7Generator({ clock: () => ms, random: seqRandom() });
    const u = gen();
    assert.equal(hexOf(u).slice(0, 12), ms.toString(16).padStart(12, '0'));
    assert.equal(nib(u, 12), 7);
    assert.equal(nib(u, 16) >> 2, 2);
    const d = decodeUuid(u);
    assert.equal(d.timestampMs, ms);
    assert.equal(d.iso, new Date(ms).toISOString());
    assert.equal(d.randomBits, 74);
  });

  it('matches the RFC 9562 appendix test vector layout', () => {
    // RFC 9562 A.6: 017F22E2-79B0-7CC3-98C4-DC0C0C07398F, unix_ts_ms = 0x017F22E279B0
    const d = decodeUuid('017F22E2-79B0-7CC3-98C4-DC0C0C07398F');
    assert.equal(d.version, 7);
    assert.equal(d.timestampMs, 0x017f22e279b0);
    assert.equal(d.timestampMs, 1645557742000);
    assert.equal(d.randomHex.length, 19);
    assert.equal(BigInt('0x' + d.randomHex), (0xcc3n << 62n) | (0x18c4dc0c0c07398fn & ((1n << 62n) - 1n)));
  });

  it('is strictly increasing within one millisecond and across clock regressions', () => {
    const times = [1000, 1000, 1000, 999, 1001];
    let i = 0;
    const gen = createUuidV7Generator({ clock: () => times[Math.min(i++, times.length - 1)], random: fixedRandom(0x10) });
    const out = Array.from({ length: 5 }, gen);
    for (let k = 1; k < out.length; k++) assert.ok(out[k - 1] < out[k], out[k - 1] + ' < ' + out[k]);
    assert.equal(decodeUuid(out[3]).timestampMs, 1000);
    assert.equal(decodeUuid(out[4]).timestampMs, 1001);
  });

  it('advances 1 ms when the 74-bit random part would overflow', () => {
    const gen = createUuidV7Generator({ clock: () => 5000, random: fixedRandom(0xff) });
    const a = gen();
    const b = gen();
    assert.equal(decodeUuid(a).timestampMs, 5000);
    assert.equal(decodeUuid(b).timestampMs, 5001);
    assert.ok(a < b);
  });
});

describe('ULID (Crockford Base32)', () => {
  it('decodes the ULID specification example', () => {
    const d = decodeUlid('01ARZ3NDEKTSV4RRFFQ69G5FAV');
    assert.equal(d.timestampMs, 1469922850259);
    assert.equal(d.iso, '2016-07-30T23:54:10.259Z');
    assert.equal(d.randomBits, 80);
    assert.equal(d.randomBinary.length, 80);
    assert.equal(BigInt('0x' + d.randomHex).toString(2).padStart(80, '0'), d.randomBinary);
  });

  it('encodes the time part and round-trips through the decoder', () => {
    assert.equal(encodeUlidTime(1469922850259), '01ARZ3NDEK');
    const ulid = buildUlid(1469922850259, BigInt('0x' + decodeUlid('01ARZ3NDEKTSV4RRFFQ69G5FAV').randomHex));
    assert.equal(ulid, '01ARZ3NDEKTSV4RRFFQ69G5FAV');
    assert.equal(encodeUlidTime(0), '0000000000');
    assert.equal(encodeUlidTime(2 ** 48 - 1), '7ZZZZZZZZZ');
  });

  it('agrees with an independent base-32 timestamp computation', () => {
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    for (const ms of [0, 1, 31, 32, 1469922850259, 1700000000123, 2 ** 48 - 1]) {
      const text = encodeUlidTime(ms);
      let n = 0;
      for (const ch of text) n = n * 32 + alphabet.indexOf(ch);
      assert.equal(n, ms);
      assert.equal(decodeUlid(text + '0'.repeat(16)).timestampMs, ms);
    }
  });

  it('is case-insensitive and rejects bad input', () => {
    assert.equal(decodeUlid('01arz3ndektsv4rrffq69g5fav').timestampMs, 1469922850259);
    assert.throws(() => decodeUlid('01ARZ3NDEKTSV4RRFFQ69G5FA'), RangeError);
    assert.throws(() => decodeUlid('01ARZ3NDEKTSV4RRFFQ69G5FAU'), RangeError);
    assert.throws(() => decodeUlid('81ARZ3NDEKTSV4RRFFQ69G5FAV'), /overflow/);
  });

  it('is lexicographically monotonic, including inside one millisecond', () => {
    const gen = createUlidGenerator({ clock: () => 1700000000000, random: seqRandom() });
    const out = Array.from({ length: 2000 }, gen);
    const sorted = out.slice().sort();
    assert.deepEqual(out, sorted);
    assert.equal(new Set(out).size, out.length);
    for (const u of out) assert.equal(decodeUlid(u).timestampMs, 1700000000000);
  });

  it('stays monotonic as the clock moves and when it goes backwards', () => {
    const times = [10, 10, 11, 5, 5, 20_000_000_000_000];
    let i = 0;
    const gen = createUlidGenerator({ clock: () => times[i++], random: seqRandom() });
    const out = times.map(gen);
    assert.deepEqual(out, out.slice().sort());
  });

  it('handles 80-bit overflow by moving to the next millisecond', () => {
    const gen = createUlidGenerator({ clock: () => 777, random: fixedRandom(0xff) });
    const a = gen();
    const b = gen();
    assert.equal(a, encodeUlidTime(777) + 'ZZZZZZZZZZZZZZZZ');
    assert.equal(decodeUlid(b).timestampMs, 778);
    assert.ok(a < b);
  });
});

describe('inspectId', () => {
  it('routes UUIDs and ULIDs and exposes colour-coded segments', () => {
    const u = inspectId('urn:uuid:017f22e2-79b0-7cc3-98c4-dc0c0c07398f');
    assert.equal(u.kind, 'uuid');
    const segs = bitSegments(u);
    assert.deepEqual(segs.map((s) => s.cls), ['timestamp', 'version', 'random', 'variant', 'random']);
    assert.equal(segs.reduce((n, s) => n + s.bits, 0), 128);
    assert.equal(segs[1].text, '0111');
    assert.equal(segs[3].text, '10');
    const l = inspectId(' 01ARZ3NDEKTSV4RRFFQ69G5FAV ');
    assert.equal(l.kind, 'ulid');
    assert.equal(bitSegments(l).join('').length > 0, true);
    assert.throws(() => inspectId(''), RangeError);
    assert.throws(() => inspectId('not-an-id'), RangeError);
  });

  it('reports non-RFC variants and other versions without a timestamp', () => {
    const d = decodeUuid('6ba7b810-9dad-11d1-80b4-00c04fd430c8');
    assert.equal(d.version, 1);
    assert.equal(d.timestampMs, null);
    assert.equal(decodeUuid('00000000-0000-0000-c000-000000000046').variant, 'Microsoft reserved (110)');
  });
});

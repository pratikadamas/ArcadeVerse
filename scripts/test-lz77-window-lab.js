'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { LZ77Codec } = require('../assets/js/lz77-window-lab.js');

describe('LZ77Codec — lossless round-trip', () => {
  const codec = new LZ77Codec(32, 16);

  it('round-trips empty string', () => {
    assert.strictEqual(codec.decode(codec.encode('')), '');
  });

  it('round-trips repetitive string', () => {
    const s = 'ABRACADABRAABRACADABRAABRACADABRA';
    const tokens = codec.encode(s);
    assert.ok(tokens.length < s.length);
    assert.strictEqual(codec.decode(tokens), s);
  });

  it('round-trips arbitrary non-repetitive string', () => {
    const s = 'The quick brown fox jumps over the lazy dog 1234567890!';
    assert.strictEqual(codec.decode(codec.encode(s)), s);
  });
});

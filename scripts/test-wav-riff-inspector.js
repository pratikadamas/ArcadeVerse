'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const W = require('../assets/js/wav-riff-inspector.js');

const { inspectWav, parseWav, encodeWav, encodeWavHeader, normalizeSpec, decodeFrames, channelStats, waveformPeaks } = W;

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, a + ' !~ ' + b);

/** Deterministic raw sample bytes (or floats) for a spec. */
function randomRaw(spec, frames, seed) {
  const rand = W.mulberry32(seed);
  const unit = spec.channels * spec.bitsPerSample / 8;
  const buf = Buffer.alloc(frames * unit);
  if (spec.format === 'float') {
    const size = spec.bitsPerSample / 8;
    for (let o = 0; o < buf.length; o += size) {
      const v = rand() * 2 - 1;
      if (size === 4) buf.writeFloatLE(v, o); else buf.writeDoubleLE(v, o);
    }
  } else {
    for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(rand() * 256);
  }
  return buf;
}

function refSample(buf, o, spec) {
  if (spec.format === 'float') return spec.bitsPerSample === 32 ? buf.readFloatLE(o) : buf.readDoubleLE(o);
  if (spec.bitsPerSample === 8) return (buf.readUInt8(o) - 128) / 128;
  if (spec.bitsPerSample === 16) return buf.readInt16LE(o) / 32768;
  if (spec.bitsPerSample === 24) return buf.readIntLE(o, 3) / 8388608;
  return buf.readInt32LE(o) / 2147483648;
}

const FORMATS = [
  { format: 'pcm', bitsPerSample: 8 }, { format: 'pcm', bitsPerSample: 16 },
  { format: 'pcm', bitsPerSample: 24 }, { format: 'pcm', bitsPerSample: 32 },
  { format: 'float', bitsPerSample: 32 }, { format: 'float', bitsPerSample: 64 }
];

const CANON = { format: 'pcm', bitsPerSample: 16, channels: 2, sampleRate: 44100 };
const canon = (frames = 10, extra) => encodeWav(Object.assign({}, CANON, extra), randomRaw(CANON, frames, 5));

function reject(bytes, code, offset, opts) {
  const r = inspectWav(bytes, opts);
  assert.equal(r.ok, false, 'expected rejection ' + code);
  assert.equal(r.error.code, code);
  if (offset !== undefined) assert.equal(r.error.offset, offset);
  assert.ok(r.error.offset >= 0 && r.error.offset <= bytes.length);
  assert.ok(r.error.message.length > 0);
  return r;
}

function patch(bytes, fn) {
  const b = Buffer.from(bytes);
  fn(b);
  return b;
}

describe('Canonical 44-byte header', () => {
  it('encodes byte-exactly the classic layout', () => {
    const head = Buffer.from(encodeWavHeader(Object.assign({ frames: 10 }, CANON)));
    assert.equal(head.length, 44);
    assert.equal(head.toString('latin1', 0, 4), 'RIFF');
    assert.equal(head.readUInt32LE(4), 36 + 40);
    assert.equal(head.toString('latin1', 8, 16), 'WAVEfmt ');
    assert.equal(head.readUInt32LE(16), 16);
    assert.equal(head.readUInt16LE(20), 1);
    assert.equal(head.readUInt16LE(22), 2);
    assert.equal(head.readUInt32LE(24), 44100);
    assert.equal(head.readUInt32LE(28), 44100 * 4);
    assert.equal(head.readUInt16LE(32), 4);
    assert.equal(head.readUInt16LE(34), 16);
    assert.equal(head.toString('latin1', 36, 40), 'data');
    assert.equal(head.readUInt32LE(40), 40);
  });

  it('reports chunk offsets for RIFF, fmt and data', () => {
    const r = inspectWav(canon());
    assert.equal(r.ok, true);
    assert.deepEqual(r.riff, { offset: 0, declaredSize: 36 + 40, end: 84, formType: 'WAVE' });
    const fmt = r.chunks.find(c => c.id === 'fmt ');
    const data = r.chunks.find(c => c.id === 'data');
    assert.equal(fmt.offset, 12);
    assert.equal(fmt.bodyOffset, 20);
    assert.equal(data.offset, 36);
    assert.equal(data.bodyOffset, 44);
    assert.equal(r.data.offset, 44);
    assert.deepEqual(r.regions.map(g => [g.kind, g.start, g.end]), [
      ['riff', 0, 12], ['hdr', 12, 20], ['fmt', 20, 36], ['hdr', 36, 44], ['data', 44, 84]
    ]);
  });

  it('derives byte rate, block align, frame count and duration with passing checks', () => {
    const r = inspectWav(canon(44100));
    assert.equal(r.fmt.byteRate, 176400);
    assert.equal(r.fmt.blockAlign, 4);
    assert.equal(r.derived.frameCount, 44100);
    assert.equal(r.derived.duration, 1);
    assert.ok(r.checks.every(c => c.ok), JSON.stringify(r.checks));
    assert.deepEqual(r.warnings, []);
  });

  it('parseWav throws a positioned WavError for rejected input', () => {
    assert.throws(() => parseWav(Buffer.from('RIFX00000000')), e => e instanceof W.WavError && e.code === 'BAD_MAGIC' && e.offset === 0);
    assert.equal(parseWav(canon()).ok, true);
  });
});

describe('Header round trip over many format combinations', () => {
  let count = 0;
  for (const f of FORMATS) {
    for (const channels of [1, 2, 3, 6]) {
      for (const sampleRate of [8000, 44100, 96000]) {
        for (const extensible of [false, true]) {
          const spec = Object.assign({}, f, { channels, sampleRate, extensible, frames: 7 });
          it('round trips ' + f.format + f.bitsPerSample + ' x' + channels + ' @' + sampleRate + (extensible ? ' ext' : ''), () => {
            const norm = normalizeSpec(spec);
            const bytes = encodeWav(spec, randomRaw(norm, 7, count));
            const r = inspectWav(bytes);
            assert.equal(r.ok, true, JSON.stringify(r.error));
            const want = Object.assign({}, norm);
            delete want.extra;
            assert.deepEqual(r.spec, want);
            assert.equal(r.derived.frameCount, 7);
            assert.equal(r.fmt.blockAlign, channels * f.bitsPerSample / 8);
            assert.equal(r.fmt.byteRate, sampleRate * channels * f.bitsPerSample / 8);
            assert.equal(r.fmt.extensible, extensible);
            assert.equal(r.riff.declaredSize + 8, bytes.length);
            assert.deepEqual(r.warnings, []);
          });
          count++;
        }
      }
    }
  }

  it('round trips INFO metadata, fact and extra chunks', () => {
    const spec = { format: 'float', bitsPerSample: 32, channels: 2, sampleRate: 48000, info: { INAM: 'Title', IART: 'Artist X', ICMT: 'odd' }, extra: [{ id: 'junk', data: Uint8Array.of(1, 2, 3) }] };
    const bytes = encodeWav(Object.assign({}, spec), [new Float32Array(5), new Float32Array(5)]);
    const r = inspectWav(bytes);
    assert.equal(r.ok, true);
    assert.deepEqual(r.spec.info, { INAM: 'Title', IART: 'Artist X', ICMT: 'odd' });
    assert.equal(r.spec.fact, true);
    assert.equal(r.fact.sampleLength, 5);
    assert.deepEqual(r.info.map(e => [e.id, e.name, e.value]), [['INAM', 'Title', 'Title'], ['IART', 'Artist', 'Artist X'], ['ICMT', 'Comment', 'odd']]);
    const junk = r.chunks.find(c => c.id === 'junk');
    assert.equal(junk.size, 3);
    assert.equal(junk.padded, true);
    assert.equal(junk.known, false);
    assert.equal(r.data.offset % 2, 0);
  });

  it('preserves extensible validBits and channel mask', () => {
    const bytes = encodeWav({ format: 'pcm', bitsPerSample: 32, validBits: 24, channels: 2, extensible: true, channelMask: 3, frames: 2 });
    const r = inspectWav(bytes);
    assert.equal(r.ok, true);
    assert.equal(r.fmt.tag, 0xFFFE);
    assert.equal(r.fmt.effectiveTag, 1);
    assert.equal(r.fmt.validBits, 24);
    assert.equal(r.fmt.channelMask, 3);
    assert.match(r.fmt.formatName, /Extensible/);
  });

  it('rejects invalid encoder specs', () => {
    assert.throws(() => normalizeSpec({ format: 'pcm', bitsPerSample: 12 }), RangeError);
    assert.throws(() => normalizeSpec({ format: 'float', bitsPerSample: 16 }), RangeError);
    assert.throws(() => normalizeSpec({ channels: 0 }), RangeError);
    assert.throws(() => normalizeSpec({ sampleRate: 0 }), RangeError);
    assert.throws(() => normalizeSpec({ extensible: true, validBits: 99 }), RangeError);
    assert.throws(() => normalizeSpec({ info: { TOOLONG: 'x' } }), RangeError);
    assert.throws(() => normalizeSpec({ extra: [{ id: 'data', data: new Uint8Array(1) }] }), RangeError);
    assert.throws(() => encodeWav({ channels: 2 }, [new Float32Array(1)]), RangeError);
  });
});

describe('Sample decoding against Buffer references', () => {
  for (const f of FORMATS) {
    for (const channels of [1, 2, 3]) {
      it('decodes ' + f.format + f.bitsPerSample + ' x' + channels + ' like Buffer.read*', () => {
        const spec = Object.assign({ channels, sampleRate: 8000 }, f);
        const raw = randomRaw(spec, 40, channels * 13 + f.bitsPerSample);
        const r = inspectWav(encodeWav(spec, raw));
        const bytes = encodeWav(spec, raw);
        const dec = decodeFrames(bytes, r, 0);
        assert.equal(dec.count, 40);
        const size = f.bitsPerSample / 8;
        for (let i = 0; i < 40; i++) {
          for (let c = 0; c < channels; c++) {
            const ref = refSample(raw, (i * channels + c) * size, spec);
            assert.equal(dec.channels[c][i], ref, 'frame ' + i + ' ch ' + c);
          }
        }
      });
    }
  }

  it('slices frames with startFrame and clamps counts', () => {
    const bytes = canon(20);
    const r = inspectWav(bytes);
    const all = decodeFrames(bytes, r, 0);
    const part = decodeFrames(bytes, r, 5, 4);
    assert.equal(part.startFrame, 5);
    assert.equal(part.count, 4);
    assert.deepEqual(Array.from(part.channels[1]), Array.from(all.channels[1].subarray(5, 9)));
    assert.equal(decodeFrames(bytes, r, 18, 99).count, 2);
    assert.equal(decodeFrames(bytes, r, 99, 4).count, 0);
    assert.equal(decodeFrames(bytes, r, -5, 1).startFrame, 0);
  });

  it('normalises full-scale values exactly', () => {
    const b8 = encodeWav({ format: 'pcm', bitsPerSample: 8, channels: 1 }, Uint8Array.of(0, 128, 255));
    assert.deepEqual(Array.from(decodeFrames(b8, inspectWav(b8)).channels[0]), [-1, 0, 127 / 128]);
    const b16 = encodeWav({ format: 'pcm', bitsPerSample: 16, channels: 1 }, Uint8Array.of(0x00, 0x80, 0xFF, 0x7F));
    assert.deepEqual(Array.from(decodeFrames(b16, inspectWav(b16)).channels[0]), [-1, 32767 / 32768]);
    const b24 = encodeWav({ format: 'pcm', bitsPerSample: 24, channels: 1 }, Uint8Array.of(0, 0, 0x80, 0xFF, 0xFF, 0x7F));
    assert.deepEqual(Array.from(decodeFrames(b24, inspectWav(b24)).channels[0]), [-1, 8388607 / 8388608]);
  });

  it('computes min, max, peak, mean and RMS', () => {
    const spec = { format: 'pcm', bitsPerSample: 16, channels: 2, sampleRate: 8000 };
    const raw = randomRaw(spec, 500, 99);
    const bytes = encodeWav(spec, raw);
    const stats = channelStats(bytes, inspectWav(bytes));
    for (let c = 0; c < 2; c++) {
      let min = Infinity, max = -Infinity, sum = 0, sq = 0;
      for (let i = 0; i < 500; i++) {
        const v = raw.readInt16LE((i * 2 + c) * 2) / 32768;
        min = Math.min(min, v); max = Math.max(max, v); sum += v; sq += v * v;
      }
      assert.equal(stats[c].count, 500);
      assert.equal(stats[c].min, min);
      assert.equal(stats[c].max, max);
      assert.equal(stats[c].peak, Math.max(-min, max));
      close(stats[c].mean, sum / 500);
      close(stats[c].rms, Math.sqrt(sq / 500));
    }
  });

  it('skips non-finite float samples in the statistics', () => {
    const raw = Buffer.alloc(12);
    raw.writeFloatLE(0.5, 0); raw.writeFloatLE(NaN, 4); raw.writeFloatLE(-0.25, 8);
    const bytes = encodeWav({ format: 'float', bitsPerSample: 32, channels: 1 }, raw);
    const s = channelStats(bytes, inspectWav(bytes))[0];
    assert.equal(s.nonFinite, 1);
    assert.equal(s.count, 2);
    assert.equal(s.peak, 0.5);
  });

  it('builds waveform peaks that match brute force', () => {
    const spec = { format: 'pcm', bitsPerSample: 16, channels: 1, sampleRate: 8000 };
    const raw = randomRaw(spec, 1000, 3);
    const bytes = encodeWav(spec, raw);
    const r = inspectWav(bytes);
    const pk = waveformPeaks(bytes, r, 10, 0);
    for (let i = 0; i < 10; i++) {
      let lo = Infinity, hi = -Infinity;
      for (let k = i * 100; k < (i + 1) * 100; k++) {
        const v = raw.readInt16LE(k * 2) / 32768;
        lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      close(pk.min[i], lo, 1e-6);
      close(pk.max[i], hi, 1e-6);
    }
    const few = waveformPeaks(bytes, inspectWav(canon(3)), 10, 0);
    assert.equal(few.min.length, 10);
  });

  it('refuses to decode rejected or non-PCM files', () => {
    const bad = inspectWav(Buffer.from('nope'));
    assert.throws(() => decodeFrames(Buffer.from('nope'), bad, 0));
    const adpcm = patch(canon(), b => { b.writeUInt16LE(2, 20); });
    const r = inspectWav(adpcm);
    assert.equal(r.ok, true);
    assert.equal(r.fmt.decodable, false);
    assert.equal(r.fmt.formatName, 'MS ADPCM');
    assert.throws(() => channelStats(adpcm, r));
  });
});

describe('Chunk walking', () => {
  const chunk = (id, body) => {
    const b = Buffer.alloc(8 + body.length + (body.length & 1));
    b.write(id, 0, 'latin1');
    b.writeUInt32LE(body.length, 4);
    Buffer.from(body).copy(b, 8);
    return b;
  };
  const riff = parts => {
    const body = Buffer.concat([Buffer.from('WAVE')].concat(parts));
    const head = Buffer.alloc(8);
    head.write('RIFF', 0, 'latin1');
    head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, body]);
  };
  const fmt16 = (ch, rate, bits) => {
    const b = Buffer.alloc(16);
    b.writeUInt16LE(1, 0); b.writeUInt16LE(ch, 2); b.writeUInt32LE(rate, 4);
    b.writeUInt32LE(rate * ch * bits / 8, 8); b.writeUInt16LE(ch * bits / 8, 12); b.writeUInt16LE(bits, 14);
    return b;
  };

  it('skips unknown chunks and honours odd-size padding', () => {
    const file = riff([chunk('JUNK', Buffer.from([9, 9, 9])), chunk('fmt ', fmt16(1, 8000, 8)), chunk('abcd', Buffer.from([1])), chunk('data', Buffer.from([128, 129, 130, 131, 132]))]);
    const r = inspectWav(file);
    assert.equal(r.ok, true, JSON.stringify(r.error));
    assert.deepEqual(r.chunks.map(c => c.id), ['JUNK', 'fmt ', 'abcd', 'data']);
    assert.equal(r.chunks[0].padded, true);
    assert.equal(r.chunks[2].padded, true);
    assert.equal(r.chunks[3].padded, true);
    assert.equal(r.chunks[1].offset, 12 + 12);
    assert.equal(r.derived.frameCount, 5);
    assert.deepEqual(Array.from(decodeFrames(file, r).channels[0]), [0, 1 / 128, 2 / 128, 3 / 128, 4 / 128]);
  });

  it('tolerates a missing final pad byte with a warning', () => {
    const file = riff([chunk('fmt ', fmt16(1, 8000, 8)), chunk('data', Buffer.from([128, 128, 128]))]).subarray(0, -1);
    const patched = Buffer.from(file);
    patched.writeUInt32LE(patched.length - 8, 4);
    const r = inspectWav(patched);
    assert.equal(r.ok, true);
    assert.equal(r.chunks[1].padded, false);
    assert.ok(r.warnings.some(w => /no pad byte/.test(w.message)));
  });

  it('parses LIST/INFO and ignores other LIST forms', () => {
    const info = Buffer.concat([Buffer.from('INFO'), chunk('INAM', Buffer.from('Song\0')), chunk('ISFT', Buffer.from('X\0'))]);
    const other = Buffer.concat([Buffer.from('adtl'), Buffer.alloc(4)]);
    const file = riff([chunk('fmt ', fmt16(1, 8000, 8)), chunk('LIST', info), chunk('LIST', other), chunk('data', Buffer.alloc(2, 128))]);
    const r = inspectWav(file);
    assert.equal(r.ok, true);
    assert.deepEqual(r.info.map(e => [e.id, e.value]), [['INAM', 'Song'], ['ISFT', 'X']]);
    assert.equal(r.chunks[1].note, 'INFO');
    assert.equal(r.chunks[2].note, 'adtl');
  });

  it('warns about a damaged INFO sub-chunk without failing', () => {
    const info = Buffer.concat([Buffer.from('INFO'), Buffer.from('INAM'), Buffer.from([0xFF, 0, 0, 0])]);
    const file = riff([chunk('fmt ', fmt16(1, 8000, 8)), chunk('LIST', info), chunk('data', Buffer.alloc(2, 128))]);
    const r = inspectWav(file);
    assert.equal(r.ok, true);
    assert.ok(r.warnings.some(w => /INFO sub-chunk/.test(w.message)));
  });

  it('reports trailing bytes after the RIFF container', () => {
    const r = inspectWav(Buffer.concat([canon(), Buffer.from('tail')]));
    assert.equal(r.ok, true);
    assert.ok(r.warnings.some(w => /follow the end of the RIFF/.test(w.message)));
    assert.equal(r.checks.find(c => c.id === 'riffSize').ok, false);
  });

  it('flags a partial trailing frame, byte rate mismatch and fact mismatch as warnings', () => {
    const odd = riff([chunk('fmt ', fmt16(2, 8000, 16)), chunk('data', Buffer.alloc(10))]);
    const r1 = inspectWav(odd);
    assert.equal(r1.ok, true);
    assert.equal(r1.derived.frameCount, 2);
    assert.equal(r1.derived.partialFrameBytes, 2);
    assert.ok(r1.warnings.some(w => /whole number of frames/.test(w.message)));
    const r2 = inspectWav(patch(canon(), b => b.writeUInt32LE(1234, 28)));
    assert.equal(r2.ok, true);
    assert.equal(r2.checks.find(c => c.id === 'byteRate').ok, false);
    const r3 = inspectWav(encodeWav({ format: 'float', bitsPerSample: 32, channels: 1, frames: 4 }));
    assert.equal(r3.checks.find(c => c.id === 'fact').ok, true);
    const factOffset = r3.chunks.find(c => c.id === 'fact').bodyOffset;
    const r4 = inspectWav(patch(encodeWav({ format: 'float', bitsPerSample: 32, channels: 1, frames: 4 }), b => b.writeUInt32LE(99, factOffset)));
    assert.equal(r4.ok, true);
    assert.equal(r4.checks.find(c => c.id === 'fact').ok, false);
  });

  it('handles an empty data chunk and extensible subformat GUID mismatch', () => {
    const r = inspectWav(encodeWav({ format: 'pcm', bitsPerSample: 16, channels: 1, frames: 0 }));
    assert.equal(r.ok, true);
    assert.equal(r.derived.frameCount, 0);
    assert.equal(channelStats(encodeWav({ channels: 1 }), r)[0].count, 0);
    const bytes = encodeWav({ format: 'pcm', bitsPerSample: 16, channels: 1, extensible: true, frames: 1 });
    const ri = inspectWav(patch(bytes, b => { b[20 + 26 + 5] = 0x77; }));
    assert.equal(ri.ok, true);
    assert.equal(ri.fmt.decodable, false);
    assert.ok(ri.warnings.some(w => /GUID/.test(w.message)));
  });
});

describe('Malformed RIFF rejection with positions', () => {
  const good = canon(10);

  it('rejects bad magic at byte 0', () => {
    reject(patch(good, b => b.write('RIFX', 0, 'latin1')), 'BAD_MAGIC', 0);
    reject(patch(good, b => b.write('RF64', 0, 'latin1')), 'BAD_MAGIC', 0);
    reject(Buffer.from('definitely not a wave file'), 'BAD_MAGIC', 0);
  });
  it('rejects too short input', () => {
    reject(Buffer.alloc(0), 'TOO_SHORT', 0);
    reject(good.subarray(0, 11), 'TOO_SHORT', 0);
  });
  it('rejects a wrong form type at byte 8', () => {
    reject(patch(good, b => b.write('AVI ', 8, 'latin1')), 'BAD_FORM', 8);
  });
  it('rejects RIFF sizes that are too small or larger than the file', () => {
    reject(patch(good, b => b.writeUInt32LE(2, 4)), 'BAD_RIFF_SIZE', 4);
    reject(patch(good, b => b.writeUInt32LE(good.length, 4)), 'RIFF_SIZE_EXCEEDS_FILE', 4);
  });
  it('rejects a truncated non-data chunk at its size field', () => {
    const r = reject(good.subarray(0, 30), 'RIFF_SIZE_EXCEEDS_FILE', 4);
    assert.equal(r.ok, false);
    const fixed = patch(good.subarray(0, 30), b => b.writeUInt32LE(30 - 8, 4));
    reject(fixed, 'TRUNCATED_CHUNK', 16);
  });
  it('rejects a data chunk larger than the file', () => {
    const lie = patch(good, b => b.writeUInt32LE(1000000, 40));
    reject(lie, 'DATA_EXCEEDS_FILE', 40);
    const cut = patch(good.subarray(0, 60), b => b.writeUInt32LE(60 - 8, 4));
    const r = reject(cut, 'DATA_EXCEEDS_FILE', 40);
    assert.equal(r.chunks.length, 1, 'chunks found before the failure are kept');
    assert.equal(r.fmt.channels, 2);
  });
  it('rejects a short fmt chunk', () => {
    reject(patch(good, b => b.writeUInt32LE(8, 16)), 'FMT_TOO_SHORT', 16);
  });
  it('rejects zero channels, sample rate and bit depth', () => {
    reject(patch(good, b => b.writeUInt16LE(0, 22)), 'ZERO_CHANNELS', 22);
    reject(patch(good, b => b.writeUInt32LE(0, 24)), 'ZERO_SAMPLE_RATE', 24);
    reject(patch(good, b => b.writeUInt16LE(0, 34)), 'ZERO_BIT_DEPTH', 34);
  });
  it('rejects block align mismatches and unsupported bit depths', () => {
    reject(patch(good, b => b.writeUInt16LE(5, 32)), 'BLOCK_ALIGN_MISMATCH', 32);
    reject(patch(good, b => { b.writeUInt16LE(12, 34); b.writeUInt16LE(3, 32); }), 'UNSUPPORTED_BIT_DEPTH', 34);
    const f = encodeWav({ format: 'float', bitsPerSample: 32, channels: 1, frames: 1 });
    reject(patch(f, b => { b.writeUInt16LE(16, 34); b.writeUInt16LE(2, 32); }), 'UNSUPPORTED_BIT_DEPTH', 34);
  });
  it('rejects invalid extensible headers', () => {
    const ext = encodeWav({ format: 'pcm', bitsPerSample: 16, channels: 2, extensible: true, frames: 1 });
    reject(patch(ext, b => b.writeUInt32LE(18, 16)), 'FMT_EXTENSIBLE_SHORT', 36);
    reject(patch(ext, b => b.writeUInt16LE(0, 36)), 'FMT_EXTENSIBLE_SHORT', 36);
    reject(patch(ext, b => b.writeUInt16LE(17, 38)), 'BAD_VALID_BITS', 38);
    reject(patch(ext, b => b.writeUInt16LE(0, 38)), 'BAD_VALID_BITS', 38);
  });
  it('rejects missing, duplicate and misordered chunks', () => {
    reject(patch(good, b => b.write('fmx ', 12, 'latin1')), 'DATA_BEFORE_FMT', 36);
    reject(patch(good, b => b.write('datx', 36, 'latin1')), 'MISSING_DATA', good.length);
    const dup = Buffer.concat([good.subarray(0, 36), good.subarray(12, 36), good.subarray(36)]);
    dup.writeUInt32LE(dup.length - 8, 4);
    reject(dup, 'DUPLICATE_FMT', 36);
    const noFmt = Buffer.concat([good.subarray(0, 12), Buffer.from([0x4a, 0x55, 0x4e, 0x4b, 0, 0, 0, 0])]);
    noFmt.writeUInt32LE(noFmt.length - 8, 4);
    reject(noFmt, 'MISSING_FMT', noFmt.length);
  });
  it('rejects a chunk that overruns the RIFF body even when the file continues', () => {
    const lie = patch(Buffer.concat([good, Buffer.alloc(100)]), b => b.writeUInt32LE(1000000, 16));
    reject(lie, 'TRUNCATED_CHUNK', 16);
  });
  it('rejects non-binary input without throwing', () => {
    const r = inspectWav('a string');
    assert.equal(r.ok, false);
    assert.equal(r.error.code, 'NOT_BINARY');
    assert.equal(inspectWav(null).ok, false);
    assert.equal(inspectWav(undefined).ok, false);
  });
});

describe('Truncated data policy', () => {
  it('rejects truncated data by default and tolerates it with allowTruncatedData', () => {
    const bytes = canon(100);
    const cut = bytes.subarray(0, 44 + 4 * 30 + 2);
    reject(cut, 'RIFF_SIZE_EXCEEDS_FILE', 4);
    const r = inspectWav(cut, { allowTruncatedData: true });
    assert.equal(r.ok, true);
    assert.equal(r.data.truncated, true);
    assert.equal(r.data.size, 4 * 30 + 2);
    assert.equal(r.data.declaredSize, 400);
    assert.equal(r.derived.frameCount, 30);
    assert.equal(r.checks.find(c => c.id === 'dataSize').ok, false);
    assert.ok(r.warnings.length >= 2);
    assert.equal(decodeFrames(cut, r, 0).count, 30);
  });
  it('tolerates a header-only file when asked', () => {
    const head = encodeWavHeader(Object.assign({ frames: 10 }, CANON));
    reject(head, 'RIFF_SIZE_EXCEEDS_FILE', 4);
    const r = inspectWav(head, { allowTruncatedData: true });
    assert.equal(r.ok, true);
    assert.equal(r.derived.frameCount, 0);
  });
  it('still rejects a data chunk that fits the RIFF size but not the file with strict mode', () => {
    const lie = patch(canon(10), b => b.writeUInt32LE(2000, 40));
    reject(lie, 'DATA_EXCEEDS_FILE', 40);
    const r = inspectWav(lie, { allowTruncatedData: true });
    assert.equal(r.ok, true);
    assert.equal(r.data.size, 40);
  });
});

describe('Generator and corruption helpers', () => {
  for (const preset of W.GENERATOR_PRESETS) {
    it('generates a parseable file for preset ' + preset.id, () => {
      const g = W.generateTestWav({ format: preset.format, bitsPerSample: preset.bitsPerSample, extensible: !!preset.extensible, channels: 2, sampleRate: 8000, seconds: 0.1, shape: 'sine' });
      const r = inspectWav(g.bytes);
      assert.equal(r.ok, true);
      assert.deepEqual(r.spec, g.spec, 'spec round trip');
      const stats = channelStats(g.bytes, r);
      assert.ok(stats[0].peak > 0.5 && stats[0].peak <= 1.0001);
      const lsb = preset.format === 'float' ? 1e-6 : 1 / Math.pow(2, preset.bitsPerSample - 1) * 1.01;
      const dec = decodeFrames(g.bytes, r, 100, 3);
      for (let i = 0; i < 3; i++) close(dec.channels[0][i], 0.8 * Math.sin(2 * Math.PI * 440 * (100 + i) / 8000), lsb);
    });
  }

  for (const shape of ['sine', 'square', 'sweep', 'noise']) {
    it('generates the ' + shape + ' shape deterministically', () => {
      const a = W.generateTestWav({ shape, seconds: 0.05 }).bytes;
      const b = W.generateTestWav({ shape, seconds: 0.05 }).bytes;
      assert.deepEqual(Buffer.from(a), Buffer.from(b));
    });
  }

  it('corrupts files into the advertised defects', () => {
    const base = W.generateTestWav({ seconds: 0.1 }).bytes;
    assert.equal(inspectWav(W.corruptWav(base, 'badMagic')).error.code, 'BAD_MAGIC');
    assert.equal(inspectWav(W.corruptWav(base, 'truncated')).error.code, 'RIFF_SIZE_EXCEEDS_FILE');
    assert.equal(inspectWav(W.corruptWav(base, 'blockAlign')).error.code, 'BLOCK_ALIGN_MISMATCH');
    assert.equal(inspectWav(W.corruptWav(base, 'zeroChannels')).error.code, 'ZERO_CHANNELS');
    assert.throws(() => W.corruptWav(base, 'nope'), RangeError);
    assert.equal(inspectWav(base).ok, true, 'original untouched');
  });

  it('builds an annotated hex view model', () => {
    const bytes = canon(4);
    const r = inspectWav(bytes);
    const rows = W.hexRows(bytes, r.regions, 0, 48, 8);
    assert.equal(rows.length, 6);
    assert.equal(rows[0].cells[0].hex, '52');
    assert.equal(rows[0].cells[0].ascii, 'R');
    assert.equal(rows[0].cells[0].kind, 'riff');
    assert.equal(rows[1].cells[4].kind, 'hdr');
    assert.equal(rows[2].cells[4].kind, 'fmt');
    assert.equal(rows[5].cells[4].kind, 'data');
    assert.equal(W.hexRows(bytes, [], 0, 4)[0].cells[0].kind, 'none');
  });
});

describe('Fuzzing never throws', () => {
  function checkNoThrow(bytes, opts) {
    let r;
    assert.doesNotThrow(() => { r = inspectWav(bytes, opts); });
    assert.equal(typeof r.ok, 'boolean');
    assert.equal(r.ok, r.error === null);
    if (r.error) {
      assert.equal(typeof r.error.code, 'string');
      assert.ok(Number.isInteger(r.error.offset) && r.error.offset >= 0 && r.error.offset <= bytes.length, 'offset ' + r.error.offset + ' of ' + bytes.length);
      assert.notEqual(r.error.code, 'INTERNAL', r.error.message);
    } else {
      assert.ok(r.derived.frameCount >= 0 && Number.isFinite(r.derived.duration));
      if (r.fmt.decodable) {
        assert.doesNotThrow(() => {
          decodeFrames(bytes, r, 0, 16);
          channelStats(bytes, r);
          waveformPeaks(bytes, r, 32, 0);
        });
      }
    }
    r.chunks.forEach(c => assert.ok(c.offset >= 12 && c.endOffset <= bytes.length + 1));
    assert.doesNotThrow(() => W.hexRows(bytes, r.regions, 0, 64));
    return r;
  }

  it('survives purely random byte strings', () => {
    const rand = W.mulberry32(2024);
    for (let n = 0; n < 1500; n++) {
      const len = Math.floor(rand() * 200);
      const b = new Uint8Array(len);
      for (let i = 0; i < len; i++) b[i] = Math.floor(rand() * 256);
      checkNoThrow(b);
    }
  });

  it('survives random bytes behind a valid RIFF/WAVE prefix', () => {
    const rand = W.mulberry32(77);
    for (let n = 0; n < 1500; n++) {
      const len = 12 + Math.floor(rand() * 120);
      const b = new Uint8Array(len);
      for (let i = 12; i < len; i++) b[i] = Math.floor(rand() * 256);
      b.set([0x52, 0x49, 0x46, 0x46], 0);
      b.set([0x57, 0x41, 0x56, 0x45], 8);
      new DataView(b.buffer).setUint32(4, len - 8, true);
      checkNoThrow(b);
      checkNoThrow(b, { allowTruncatedData: true });
    }
  });

  it('survives byte flips, truncation and splices of valid files', () => {
    const rand = W.mulberry32(5150);
    const seeds = [
      canon(8),
      encodeWav({ format: 'float', bitsPerSample: 32, channels: 2, extensible: true, info: { INAM: 'abc' }, extra: [{ id: 'junk', data: Uint8Array.of(1, 2, 3) }] }, [new Float32Array(6), new Float32Array(6)]),
      W.generateTestWav({ seconds: 0.01, bitsPerSample: 24, channels: 3 }).bytes
    ];
    let accepted = 0;
    for (let n = 0; n < 3000; n++) {
      const base = Uint8Array.from(seeds[n % seeds.length]);
      const flips = 1 + Math.floor(rand() * 4);
      for (let k = 0; k < flips; k++) base[Math.floor(rand() * base.length)] = Math.floor(rand() * 256);
      let b = base;
      const mode = n % 3;
      if (mode === 1) b = base.slice(0, Math.floor(rand() * base.length));
      if (mode === 2) b = Uint8Array.from([...base, ...base.subarray(0, Math.floor(rand() * 40))]);
      if (checkNoThrow(b, { allowTruncatedData: n % 2 === 0 }).ok) accepted++;
    }
    assert.ok(accepted > 0 && accepted < 3000, 'fuzzer reached both outcomes: ' + accepted);
  });

  it('survives hostile size fields', () => {
    const sizes = [0, 1, 2, 3, 0xFFFFFFFF, 0xFFFFFFFE, 0x80000000, 0x7FFFFFFF];
    sizes.forEach(riff => sizes.forEach(chunk => {
      const b = Buffer.from(canon(4));
      b.writeUInt32LE(riff, 4);
      b.writeUInt32LE(chunk, 16);
      checkNoThrow(b);
      b.writeUInt32LE(chunk, 40);
      checkNoThrow(b, { allowTruncatedData: true });
    }));
  });

  it('accepts ArrayBuffer, Uint8Array, Buffer and DataView inputs alike', () => {
    const buf = Buffer.from(canon(3));
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    const a = inspectWav(buf);
    assert.deepEqual(inspectWav(ab).spec, a.spec);
    assert.deepEqual(inspectWav(new Uint8Array(ab)).spec, a.spec);
    assert.deepEqual(inspectWav(new DataView(ab)).spec, a.spec);
  });
});

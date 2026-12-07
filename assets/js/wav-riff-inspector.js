/**
 * wav-riff-inspector.js
 * Offline RIFF / WAVE header and PCM sample-frame inspector. Pure Vanilla JS, no libraries.
 *
 * Engine (no DOM, runs in node and browsers):
 *   inspectWav(bytes, opts)      RIFF/WAVE chunk walker. Never throws; returns { ok, error, warnings,
 *                                chunks, fmt, data, fact, info, derived, checks, spec, regions }.
 *                                Fatal problems are reported as error = { code, message, offset }.
 *   encodeWavHeader / encodeWav  header encoder (round trip: inspectWav(encode(spec)).spec equals the
 *                                normalised spec).
 *   decodeFrames / channelStats / waveformPeaks   PCM and float sample decoding to normalised floats.
 *   generateTestWav / corruptWav built-in test file generator and deliberate breakage for demos.
 *
 * Supported sample formats: PCM 8-bit unsigned, 16/24/32-bit signed little endian, IEEE float 32/64,
 * WAVE_FORMAT_EXTENSIBLE wrapping PCM or float. Other format tags are parsed (header only).
 *
 * Rejection policy (positioned errors): bad magic, bad form type, RIFF size larger than the file,
 * chunk larger than the file or the RIFF body, data chunk larger than the file, missing fmt or data,
 * duplicate fmt, data before fmt, zero channels / sample rate / bit depth, unsupported bit depth,
 * block align mismatch, invalid extensible fields. A truncated data chunk is rejected unless the
 * caller passes { allowTruncatedData: true }, in which case it is clamped and a warning is added.
 * Softer inconsistencies (byte rate, partial trailing frame, trailing bytes, fact length, missing
 * pad byte) are warnings and also appear in the consistency checks list.
 *
 * UI: window.WavRiffInspector.mount(container) builds the inspector (file input, generator, header
 * table, chunk table, checks, waveform canvas, statistics, frame table, annotated hex view).
 */
(function () {
  'use strict';

  const TAG_PCM = 1;
  const TAG_FLOAT = 3;
  const TAG_EXTENSIBLE = 0xFFFE;
  const MAX_CHUNKS = 4096;
  const SUBFORMAT_TAIL = [0x00, 0x00, 0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00, 0xAA, 0x00, 0x38, 0x9B, 0x71];
  const RESERVED_IDS = ['RIFF', 'WAVE', 'fmt ', 'data', 'LIST', 'fact'];
  const FORMAT_NAMES = { 1: 'PCM', 2: 'MS ADPCM', 3: 'IEEE float', 6: 'A-law', 7: 'mu-law', 0x11: 'IMA ADPCM', 0x55: 'MPEG Layer 3', 0xFFFE: 'Extensible' };
  const INFO_NAMES = {
    INAM: 'Title', IART: 'Artist', ICMT: 'Comment', ISFT: 'Software', ICRD: 'Date', IGNR: 'Genre',
    ICOP: 'Copyright', IENG: 'Engineer', IPRD: 'Product', ISBJ: 'Subject', ITRK: 'Track'
  };

  class WavError extends Error {
    constructor(code, message, offset) {
      super(message + ' at byte ' + offset);
      this.name = 'WavError';
      this.code = code;
      this.reason = message;
      this.offset = offset;
    }
  }

  const fail = (code, message, offset) => { throw new WavError(code, message, offset); };

  /* ---------- Byte helpers ---------- */

  function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    throw new TypeError('input must be an ArrayBuffer or a typed array');
  }

  function fourcc(b, o) {
    return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  }

  function safeId(id) {
    return id.replace(/[^\x20-\x7e]/g, '?');
  }

  function viewOf(b) {
    return new DataView(b.buffer, b.byteOffset, b.byteLength);
  }

  const hex = (n, w) => '0x' + n.toString(16).toUpperCase().padStart(w || 2, '0');

  /* ---------- Sample readers and writers ---------- */

  function isDecodable(fmt) {
    return !!fmt && (fmt.effectiveTag === TAG_PCM || fmt.effectiveTag === TAG_FLOAT);
  }

  /** Returns (dataView, byteOffset) => normalised float for the sample layout of `fmt`. */
  function makeReader(fmt) {
    const bits = fmt.bitsPerSample;
    if (fmt.effectiveTag === TAG_FLOAT) {
      return bits === 64 ? (dv, o) => dv.getFloat64(o, true) : (dv, o) => dv.getFloat32(o, true);
    }
    if (bits === 8) return (dv, o) => (dv.getUint8(o) - 128) / 128;
    if (bits === 16) return (dv, o) => dv.getInt16(o, true) / 32768;
    if (bits === 24) {
      return (dv, o) => {
        let v = dv.getUint8(o) | (dv.getUint8(o + 1) << 8) | (dv.getUint8(o + 2) << 16);
        if (v >= 0x800000) v -= 0x1000000;
        return v / 8388608;
      };
    }
    return (dv, o) => dv.getInt32(o, true) / 2147483648;
  }

  function quantize(v, bits) {
    if (!(v === v)) v = 0;
    const max = Math.pow(2, bits - 1);
    let q = Math.round(v * max);
    if (q > max - 1) q = max - 1;
    if (q < -max) q = -max;
    return q;
  }

  function writeSample(dv, o, v, format, bits) {
    if (format === 'float') {
      if (bits === 64) dv.setFloat64(o, v, true); else dv.setFloat32(o, v, true);
      return;
    }
    const q = quantize(v, bits);
    if (bits === 8) dv.setUint8(o, q + 128);
    else if (bits === 16) dv.setInt16(o, q, true);
    else if (bits === 24) {
      const u = q & 0xFFFFFF;
      dv.setUint8(o, u & 0xFF);
      dv.setUint8(o + 1, (u >> 8) & 0xFF);
      dv.setUint8(o + 2, (u >> 16) & 0xFF);
    } else dv.setInt32(o, q, true);
  }

  /** Interleave per-channel float arrays into little endian sample bytes. */
  function encodeSamples(channelData, format, bits) {
    const channels = channelData.length;
    const frames = channels ? channelData[0].length : 0;
    const bytesPer = bits / 8;
    const out = new Uint8Array(frames * channels * bytesPer);
    const dv = viewOf(out);
    for (let f = 0; f < frames; f++) {
      for (let c = 0; c < channels; c++) {
        writeSample(dv, (f * channels + c) * bytesPer, channelData[c][f], format, bits);
      }
    }
    return out;
  }

  /* ---------- Chunk walker ---------- */

  function parseFmt(b, dv, chunk, res) {
    const o = chunk.bodyOffset;
    if (chunk.size < 16) fail('FMT_TOO_SHORT', 'fmt chunk is ' + chunk.size + ' bytes, need at least 16', chunk.offset + 4);
    const tag = dv.getUint16(o, true);
    const channels = dv.getUint16(o + 2, true);
    const sampleRate = dv.getUint32(o + 4, true);
    const byteRate = dv.getUint32(o + 8, true);
    const blockAlign = dv.getUint16(o + 12, true);
    const bits = dv.getUint16(o + 14, true);
    const cbSize = chunk.size >= 18 ? dv.getUint16(o + 16, true) : null;
    const extensible = tag === TAG_EXTENSIBLE;
    let validBits = null;
    let channelMask = null;
    let effectiveTag = tag;
    if (extensible) {
      if (chunk.size < 40 || cbSize < 22) {
        fail('FMT_EXTENSIBLE_SHORT', 'extensible fmt chunk needs 40 bytes and cbSize 22 (size ' + chunk.size + ', cbSize ' + cbSize + ')', o + 16);
      }
      validBits = dv.getUint16(o + 18, true);
      channelMask = dv.getUint32(o + 20, true);
      effectiveTag = dv.getUint16(o + 24, true);
      let standard = true;
      for (let i = 0; i < SUBFORMAT_TAIL.length; i++) if (b[o + 26 + i] !== SUBFORMAT_TAIL[i]) standard = false;
      if (!standard) res.warnings.push({ offset: o + 24, message: 'sub-format GUID is not the standard KSDATAFORMAT base; sample decoding disabled' });
      if (!standard) effectiveTag = -1;
    }
    if (channels === 0) fail('ZERO_CHANNELS', 'fmt declares zero channels', o + 2);
    if (sampleRate === 0) fail('ZERO_SAMPLE_RATE', 'fmt declares a sample rate of zero', o + 4);
    if (bits === 0) fail('ZERO_BIT_DEPTH', 'fmt declares zero bits per sample', o + 14);
    const decodable = effectiveTag === TAG_PCM || effectiveTag === TAG_FLOAT;
    if (decodable) {
      const allowed = effectiveTag === TAG_PCM ? [8, 16, 24, 32] : [32, 64];
      if (allowed.indexOf(bits) < 0) {
        fail('UNSUPPORTED_BIT_DEPTH', (effectiveTag === TAG_PCM ? 'PCM' : 'float') + ' with ' + bits + ' bits per sample is not supported (use ' + allowed.join('/') + ')', o + 14);
      }
      const expected = channels * (bits / 8);
      if (blockAlign !== expected) {
        fail('BLOCK_ALIGN_MISMATCH', 'block align is ' + blockAlign + ' but channels * bytes per sample is ' + expected, o + 12);
      }
      if (extensible && (validBits === 0 || validBits > bits)) {
        fail('BAD_VALID_BITS', 'valid bits per sample ' + validBits + ' is outside 1..' + bits, o + 18);
      }
    } else if (extensible && (validBits === 0 || validBits > bits)) {
      fail('BAD_VALID_BITS', 'valid bits per sample ' + validBits + ' is outside 1..' + bits, o + 18);
    }
    if (extensible && channelMask !== 0) {
      let pop = 0;
      for (let m = channelMask; m; m >>>= 1) pop += m & 1;
      if (pop !== channels) res.warnings.push({ offset: o + 20, message: 'channel mask selects ' + pop + ' speakers but there are ' + channels + ' channels' });
    }
    const label = FORMAT_NAMES[effectiveTag] || (effectiveTag < 0 ? 'Unknown sub-format' : 'Unknown (' + hex(tag, 4) + ')');
    return {
      offset: o, tag, effectiveTag, formatName: extensible ? 'Extensible / ' + label : label,
      channels, sampleRate, byteRate, blockAlign, bitsPerSample: bits, cbSize, extensible, validBits, channelMask, decodable
    };
  }

  function parseInfo(b, dv, chunk, res) {
    const entries = [];
    const end = chunk.bodyOffset + chunk.size;
    let pos = chunk.bodyOffset + 4;
    while (pos + 8 <= end) {
      const id = fourcc(b, pos);
      const size = dv.getUint32(pos + 4, true);
      if (pos + 8 + size > end) {
        res.warnings.push({ offset: pos, message: 'INFO sub-chunk "' + safeId(id) + '" runs past the LIST chunk; remaining entries ignored' });
        break;
      }
      let s = '';
      for (let i = 0; i < size && b[pos + 8 + i] !== 0; i++) s += String.fromCharCode(b[pos + 8 + i]);
      entries.push({ id, name: INFO_NAMES[id] || id, value: s, offset: pos });
      pos += 8 + size + (size & 1);
    }
    return entries;
  }

  function walk(b, res, opt) {
    const len = b.length;
    if (len < 12) fail('TOO_SHORT', 'file is ' + len + ' bytes, a RIFF/WAVE header needs 12', 0);
    const dv = viewOf(b);
    const magic = fourcc(b, 0);
    if (magic !== 'RIFF') {
      const extra = (magic === 'RIFX' || magic === 'RF64' || magic === 'FORM') ? ' (big-endian / 64-bit containers are not supported)' : '';
      fail('BAD_MAGIC', 'expected "RIFF" but found "' + safeId(magic) + '"' + extra, 0);
    }
    const riffSize = dv.getUint32(4, true);
    const form = fourcc(b, 8);
    if (form !== 'WAVE') fail('BAD_FORM', 'expected form type "WAVE" but found "' + safeId(form) + '"', 8);
    if (riffSize < 4) fail('BAD_RIFF_SIZE', 'RIFF size ' + riffSize + ' is smaller than the form type field', 4);
    let end = riffSize + 8;
    res.riff = { offset: 0, declaredSize: riffSize, end: Math.min(end, len), formType: form };
    if (end > len) {
      if (!opt.allowTruncatedData) fail('RIFF_SIZE_EXCEEDS_FILE', 'RIFF size declares ' + end + ' bytes but the file has ' + len, 4);
      res.warnings.push({ offset: 4, message: 'RIFF size declares ' + end + ' bytes but the file has ' + len + '; clamped' });
      end = len;
    } else if (end < len) {
      res.warnings.push({ offset: end, message: len - end + ' bytes follow the end of the RIFF container' });
    }

    let pos = 12;
    while (pos < end) {
      if (end - pos < 8) {
        res.warnings.push({ offset: pos, message: end - pos + ' stray bytes after the last chunk' });
        break;
      }
      if (res.chunks.length >= MAX_CHUNKS) fail('TOO_MANY_CHUNKS', 'more than ' + MAX_CHUNKS + ' chunks', pos);
      const id = fourcc(b, pos);
      const declared = dv.getUint32(pos + 4, true);
      const body = pos + 8;
      let bodyEnd = body + declared;
      let truncated = false;
      if (bodyEnd > end) {
        if (id === 'data' && opt.allowTruncatedData) {
          res.warnings.push({ offset: pos + 4, message: 'data chunk declares ' + declared + ' bytes but only ' + (end - body) + ' are present; clamped' });
          bodyEnd = end;
          truncated = true;
        } else if (id === 'data') {
          fail('DATA_EXCEEDS_FILE', 'data chunk declares ' + declared + ' bytes but only ' + (end - body) + ' remain', pos + 4);
        } else {
          fail('TRUNCATED_CHUNK', 'chunk "' + safeId(id) + '" declares ' + declared + ' bytes but only ' + (end - body) + ' remain', pos + 4);
        }
      }
      let padded = false;
      if (!truncated && (declared & 1)) {
        if (bodyEnd < end) padded = true;
        else res.warnings.push({ offset: bodyEnd, message: 'odd-sized chunk "' + safeId(id) + '" has no pad byte' });
      }
      const chunk = {
        id, offset: pos, bodyOffset: body, size: bodyEnd - body, declaredSize: declared,
        padded, endOffset: bodyEnd + (padded ? 1 : 0), kind: 'other', known: false
      };
      res.chunks.push(chunk);
      if (id === 'fmt ') {
        if (res.fmt) fail('DUPLICATE_FMT', 'second fmt chunk', pos);
        chunk.kind = 'fmt'; chunk.known = true;
        res.fmt = parseFmt(b, dv, chunk, res);
      } else if (id === 'data') {
        if (!res.fmt) fail('DATA_BEFORE_FMT', 'data chunk appears before the fmt chunk', pos);
        chunk.kind = 'data'; chunk.known = true;
        if (res.data) res.warnings.push({ offset: pos, message: 'additional data chunk ignored' });
        else res.data = { offset: body, size: chunk.size, declaredSize: declared, truncated };
      } else if (id === 'fact') {
        chunk.kind = 'fact'; chunk.known = true;
        if (chunk.size >= 4) res.fact = { offset: body, sampleLength: dv.getUint32(body, true) };
        else res.warnings.push({ offset: pos, message: 'fact chunk is shorter than 4 bytes' });
      } else if (id === 'LIST') {
        chunk.kind = 'list'; chunk.known = true;
        if (chunk.size >= 4 && fourcc(b, body) === 'INFO') {
          chunk.note = 'INFO';
          const entries = parseInfo(b, dv, chunk, res);
          res.info = (res.info || []).concat(entries);
        } else chunk.note = chunk.size >= 4 ? safeId(fourcc(b, body)) : '';
      }
      pos = chunk.endOffset;
    }
    if (!res.fmt) fail('MISSING_FMT', 'no fmt chunk found', Math.min(end, len));
    if (!res.data) fail('MISSING_DATA', 'no data chunk found', Math.min(end, len));
  }

  function finish(res) {
    const f = res.fmt;
    const d = res.data;
    const frameCount = f.blockAlign > 0 ? Math.floor(d.size / f.blockAlign) : 0;
    const remainder = f.blockAlign > 0 ? d.size % f.blockAlign : 0;
    res.derived = {
      dataSize: d.size,
      bytesPerSample: f.decodable ? f.bitsPerSample / 8 : null,
      bytesPerFrame: f.blockAlign,
      expectedByteRate: f.sampleRate * f.blockAlign,
      frameCount,
      duration: frameCount / f.sampleRate,
      partialFrameBytes: remainder
    };
    const checks = [];
    const add = (id, label, ok, detail) => checks.push({ id, label, ok, detail });
    if (f.decodable) {
      add('blockAlign', 'Block align = channels x bytes per sample', true, f.blockAlign + ' = ' + f.channels + ' x ' + f.bitsPerSample / 8);
    }
    add('byteRate', 'Byte rate = sample rate x block align', f.byteRate === res.derived.expectedByteRate,
      f.byteRate + (f.byteRate === res.derived.expectedByteRate ? ' matches' : ' declared, expected ' + res.derived.expectedByteRate));
    add('dataAlign', 'Data size is a whole number of frames', remainder === 0,
      remainder === 0 ? d.size + ' bytes' : remainder + ' stray bytes after ' + frameCount + ' frames');
    add('riffSize', 'RIFF size = file size - 8', res.riff.declaredSize + 8 === res.size,
      'declared ' + res.riff.declaredSize + ', file ' + (res.size - 8));
    add('dataSize', 'Data chunk fits in the file', !d.truncated, d.truncated ? 'declared ' + d.declaredSize + ', present ' + d.size : d.size + ' bytes');
    if (res.fact) {
      add('fact', 'fact sample length = frame count', res.fact.sampleLength === frameCount, res.fact.sampleLength + ' vs ' + frameCount);
    }
    res.checks = checks;
    checks.forEach(c => {
      if (!c.ok && c.id !== 'riffSize' && c.id !== 'dataSize') res.warnings.push({ offset: c.id === 'fact' ? res.fact.offset : d.offset, message: c.label + ': ' + c.detail });
    });
    const info = {};
    (res.info || []).forEach(e => { if (!(e.id in info)) info[e.id] = e.value; });
    res.spec = {
      format: f.effectiveTag === TAG_PCM ? 'pcm' : f.effectiveTag === TAG_FLOAT ? 'float' : 'other',
      channels: f.channels,
      sampleRate: f.sampleRate,
      bitsPerSample: f.bitsPerSample,
      extensible: f.extensible,
      validBits: f.validBits,
      channelMask: f.channelMask,
      frames: frameCount,
      fact: !!res.fact,
      info
    };
  }

  function buildRegions(res) {
    const regions = [];
    if (res.riff) regions.push({ start: 0, end: 12, kind: 'riff', label: 'RIFF header (RIFF, size, WAVE)' });
    res.chunks.forEach(c => {
      const name = safeId(c.id).trim();
      regions.push({ start: c.offset, end: c.bodyOffset, kind: 'hdr', label: name + ' chunk header (id, size)' });
      if (c.size > 0) regions.push({ start: c.bodyOffset, end: c.bodyOffset + c.size, kind: c.kind, label: name + ' chunk body' });
      if (c.padded) regions.push({ start: c.bodyOffset + c.size, end: c.bodyOffset + c.size + 1, kind: 'pad', label: name + ' pad byte' });
    });
    return regions;
  }

  /** Walk a RIFF/WAVE buffer. Never throws. */
  function inspectWav(input, options) {
    const opt = Object.assign({ allowTruncatedData: false }, options);
    const res = {
      ok: false, error: null, warnings: [], size: 0, riff: null, chunks: [], fmt: null, data: null,
      fact: null, info: null, derived: null, checks: [], spec: null, regions: []
    };
    let bytes;
    try {
      bytes = toBytes(input);
    } catch (e) {
      res.error = { code: 'NOT_BINARY', message: 'input is not binary data', offset: 0 };
      return res;
    }
    res.size = bytes.length;
    try {
      walk(bytes, res, opt);
      finish(res);
    } catch (e) {
      if (e instanceof WavError) res.error = { code: e.code, message: e.reason, offset: e.offset };
      else res.error = { code: 'INTERNAL', message: String(e && e.message), offset: 0 };
    }
    res.ok = res.error === null;
    res.regions = buildRegions(res);
    return res;
  }

  /** Like inspectWav but throws WavError for a rejected file. */
  function parseWav(input, options) {
    const res = inspectWav(input, options);
    if (!res.ok) throw new WavError(res.error.code, res.error.message, res.error.offset);
    return res;
  }

  /* ---------- Sample decoding ---------- */

  function requireDecodable(res) {
    if (!res || !res.ok) throw new Error('cannot decode samples of a rejected file');
    if (!res.fmt.decodable) throw new Error('format ' + res.fmt.formatName + ' cannot be decoded');
  }

  /** Decode `count` frames from `startFrame` into one Float64Array per channel. */
  function decodeFrames(input, res, startFrame, count) {
    requireDecodable(res);
    const b = toBytes(input);
    const dv = viewOf(b);
    const f = res.fmt;
    const total = res.derived.frameCount;
    const start = Math.max(0, Math.min(total, Math.floor(startFrame || 0)));
    const n = Math.max(0, Math.min(total - start, count === undefined ? total - start : Math.floor(count)));
    const read = makeReader(f);
    const bytesPer = f.bitsPerSample / 8;
    const channels = [];
    for (let c = 0; c < f.channels; c++) channels.push(new Float64Array(n));
    for (let i = 0; i < n; i++) {
      const base = res.data.offset + (start + i) * f.blockAlign;
      for (let c = 0; c < f.channels; c++) channels[c][i] = read(dv, base + c * bytesPer);
    }
    return { startFrame: start, count: n, channels };
  }

  /** Per-channel min, max, peak, mean and RMS over the whole data chunk. */
  function channelStats(input, res) {
    requireDecodable(res);
    const b = toBytes(input);
    const dv = viewOf(b);
    const f = res.fmt;
    const read = makeReader(f);
    const bytesPer = f.bitsPerSample / 8;
    const total = res.derived.frameCount;
    const out = [];
    for (let c = 0; c < f.channels; c++) {
      let min = Infinity, max = -Infinity, sum = 0, sq = 0, n = 0, bad = 0;
      for (let i = 0; i < total; i++) {
        const v = read(dv, res.data.offset + i * f.blockAlign + c * bytesPer);
        if (!isFinite(v)) { bad++; continue; }
        if (v < min) min = v;
        if (v > max) max = v;
        sum += v;
        sq += v * v;
        n++;
      }
      out.push({
        channel: c, count: n, nonFinite: bad,
        min: n ? min : 0, max: n ? max : 0,
        peak: n ? Math.max(Math.abs(min), Math.abs(max)) : 0,
        mean: n ? sum / n : 0, rms: n ? Math.sqrt(sq / n) : 0
      });
    }
    return out;
  }

  /** Min/max envelope of one channel in `buckets` buckets, for drawing. */
  function waveformPeaks(input, res, buckets, channel) {
    requireDecodable(res);
    const b = toBytes(input);
    const dv = viewOf(b);
    const f = res.fmt;
    const read = makeReader(f);
    const bytesPer = f.bitsPerSample / 8;
    const total = res.derived.frameCount;
    const n = Math.max(1, Math.floor(buckets));
    const min = new Float32Array(n);
    const max = new Float32Array(n);
    const ch = Math.max(0, Math.min(f.channels - 1, Math.floor(channel || 0)));
    for (let i = 0; i < n; i++) {
      if (!total) continue;
      const a = Math.floor(i * total / n);
      let z = Math.floor((i + 1) * total / n);
      if (z <= a) z = a + 1;
      let lo = Infinity, hi = -Infinity;
      for (let k = a; k < z && k < total; k++) {
        let v = read(dv, res.data.offset + k * f.blockAlign + ch * bytesPer);
        if (!isFinite(v)) v = 0;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      min[i] = lo === Infinity ? 0 : lo;
      max[i] = hi === -Infinity ? 0 : hi;
    }
    return { min, max };
  }

  /* ---------- Encoder ---------- */

  function defaultMask(channels) {
    return channels >= 32 ? 0 : ((Math.pow(2, channels) - 1) >>> 0);
  }

  /** Validate and canonicalise an encoder spec. Throws RangeError / TypeError on bad input. */
  function normalizeSpec(spec) {
    const s = spec || {};
    const format = s.format === 'float' ? 'float' : 'pcm';
    const bits = s.bitsPerSample === undefined ? (format === 'float' ? 32 : 16) : s.bitsPerSample;
    const allowed = format === 'float' ? [32, 64] : [8, 16, 24, 32];
    if (allowed.indexOf(bits) < 0) throw new RangeError('bitsPerSample must be one of ' + allowed.join('/') + ' for ' + format);
    const channels = s.channels === undefined ? 1 : s.channels;
    if (!Number.isInteger(channels) || channels < 1 || channels > 65535) throw new RangeError('channels must be an integer in 1..65535');
    if (channels * (bits / 8) > 65535) throw new RangeError('block align would exceed 65535');
    const sampleRate = s.sampleRate === undefined ? 44100 : s.sampleRate;
    if (!Number.isInteger(sampleRate) || sampleRate < 1 || sampleRate > 0xFFFFFFFF) throw new RangeError('sampleRate must be an integer in 1..4294967295');
    const frames = s.frames === undefined ? 0 : s.frames;
    if (!Number.isInteger(frames) || frames < 0 || frames * channels * (bits / 8) > 0xFFFFFF00) throw new RangeError('frames out of range');
    const extensible = !!s.extensible;
    let validBits = null;
    let channelMask = null;
    if (extensible) {
      validBits = s.validBits === undefined ? bits : s.validBits;
      if (!Number.isInteger(validBits) || validBits < 1 || validBits > bits) throw new RangeError('validBits must be in 1..' + bits);
      channelMask = s.channelMask === undefined ? defaultMask(channels) : s.channelMask;
      if (!Number.isInteger(channelMask) || channelMask < 0 || channelMask > 0xFFFFFFFF) throw new RangeError('channelMask must be an unsigned 32-bit integer');
    }
    const fact = s.fact === undefined ? (format === 'float' || extensible) : !!s.fact;
    const info = {};
    Object.keys(s.info || {}).forEach(id => {
      if (!/^[\x20-\x7e]{4}$/.test(id)) throw new RangeError('INFO id "' + id + '" must be 4 printable ASCII characters');
      const v = String(s.info[id]);
      for (let i = 0; i < v.length; i++) if (v.charCodeAt(i) === 0 || v.charCodeAt(i) > 255) throw new RangeError('INFO value for ' + id + ' must be Latin-1 without NUL');
      info[id] = v;
    });
    const extra = (s.extra || []).map(c => {
      if (!/^[\x20-\x7e]{4}$/.test(c.id) || RESERVED_IDS.indexOf(c.id) >= 0) throw new RangeError('extra chunk id "' + c.id + '" is invalid or reserved');
      return { id: c.id, data: toBytes(c.data) };
    });
    return { format, channels, sampleRate, bitsPerSample: bits, extensible, validBits, channelMask, frames, fact, info, extra };
  }

  function chunkBytes(id, body) {
    const pad = body.length & 1;
    const out = new Uint8Array(8 + body.length + pad);
    for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
    viewOf(out).setUint32(4, body.length, true);
    out.set(body, 8);
    return out;
  }

  function concat(parts) {
    let n = 0;
    parts.forEach(p => { n += p.length; });
    const out = new Uint8Array(n);
    let o = 0;
    parts.forEach(p => { out.set(p, o); o += p.length; });
    return out;
  }

  function fmtBody(s) {
    const tag = s.format === 'float' ? TAG_FLOAT : TAG_PCM;
    const blockAlign = s.channels * (s.bitsPerSample / 8);
    const body = new Uint8Array(s.extensible ? 40 : (s.format === 'float' ? 18 : 16));
    const dv = viewOf(body);
    dv.setUint16(0, s.extensible ? TAG_EXTENSIBLE : tag, true);
    dv.setUint16(2, s.channels, true);
    dv.setUint32(4, s.sampleRate, true);
    dv.setUint32(8, s.sampleRate * blockAlign, true);
    dv.setUint16(12, blockAlign, true);
    dv.setUint16(14, s.bitsPerSample, true);
    if (body.length >= 18) dv.setUint16(16, s.extensible ? 22 : 0, true);
    if (s.extensible) {
      dv.setUint16(18, s.validBits, true);
      dv.setUint32(20, s.channelMask, true);
      dv.setUint16(24, tag, true);
      SUBFORMAT_TAIL.forEach((v, i) => { body[26 + i] = v; });
    }
    return body;
  }

  function infoBody(info) {
    const parts = [Uint8Array.of(0x49, 0x4E, 0x46, 0x4F)];
    Object.keys(info).forEach(id => {
      const v = info[id];
      const body = new Uint8Array(v.length + 1);
      for (let i = 0; i < v.length; i++) body[i] = v.charCodeAt(i);
      parts.push(chunkBytes(id, body));
    });
    return concat(parts);
  }

  /**
   * Bytes of the file up to and including the 8-byte data chunk header. The RIFF and data sizes
   * already account for `frames` frames, so appending that much sample data (plus the pad byte for
   * odd sizes) yields a valid file.
   */
  function encodeWavHeader(spec) {
    const s = normalizeSpec(spec);
    const dataSize = s.frames * s.channels * (s.bitsPerSample / 8);
    const parts = [new Uint8Array(12), chunkBytes('fmt ', fmtBody(s))];
    if (s.fact) {
      const fact = new Uint8Array(4);
      viewOf(fact).setUint32(0, s.frames, true);
      parts.push(chunkBytes('fact', fact));
    }
    if (Object.keys(s.info).length) parts.push(chunkBytes('LIST', infoBody(s.info)));
    s.extra.forEach(c => parts.push(chunkBytes(c.id, c.data)));
    const dataHeader = new Uint8Array(8);
    dataHeader.set([0x64, 0x61, 0x74, 0x61], 0);
    viewOf(dataHeader).setUint32(4, dataSize, true);
    parts.push(dataHeader);
    const head = concat(parts);
    const dv = viewOf(head);
    head.set([0x52, 0x49, 0x46, 0x46], 0);
    dv.setUint32(4, head.length - 8 + dataSize + (dataSize & 1), true);
    head.set([0x57, 0x41, 0x56, 0x45], 8);
    return head;
  }

  /**
   * Full file. `samples` is an array of per-channel float arrays (normalised -1..1), a Uint8Array
   * of raw sample bytes, or omitted for silence of `spec.frames` frames.
   */
  function encodeWav(spec, samples) {
    let s = normalizeSpec(spec);
    let raw;
    if (samples instanceof Uint8Array) {
      const unit = s.channels * (s.bitsPerSample / 8);
      if (samples.length % unit) throw new RangeError('raw sample bytes are not a whole number of frames');
      raw = samples;
      s = Object.assign({}, s, { frames: samples.length / unit });
    } else if (samples) {
      if (samples.length !== s.channels) throw new RangeError('expected ' + s.channels + ' channel arrays');
      s = Object.assign({}, s, { frames: samples[0].length });
      raw = encodeSamples(samples, s.format, s.bitsPerSample);
    } else {
      raw = new Uint8Array(s.frames * s.channels * (s.bitsPerSample / 8));
      if (s.format === 'pcm' && s.bitsPerSample === 8) raw.fill(128);
    }
    const head = encodeWavHeader(s);
    const out = new Uint8Array(head.length + raw.length + (raw.length & 1));
    out.set(head, 0);
    out.set(raw, head.length);
    return out;
  }

  /* ---------- Test file generator and deliberate breakage ---------- */

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Synthetic tone file. Returns { bytes, spec } where spec is the canonical spec that was encoded. */
  function generateTestWav(options) {
    const o = Object.assign({ format: 'pcm', bitsPerSample: 16, channels: 2, sampleRate: 22050, seconds: 0.5, frequency: 440, shape: 'sine', extensible: false, seed: 1 }, options);
    const frames = Math.max(1, Math.round(o.seconds * o.sampleRate));
    const rand = mulberry32(o.seed);
    const data = [];
    for (let c = 0; c < o.channels; c++) {
      const arr = new Float64Array(frames);
      const freq = o.frequency * (1 + c * 0.5);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / o.sampleRate;
        let v;
        if (o.shape === 'square') v = Math.sin(2 * Math.PI * freq * t) >= 0 ? 0.6 : -0.6;
        else if (o.shape === 'noise') v = (rand() * 2 - 1) * 0.7;
        else if (o.shape === 'sweep') {
          phase += 2 * Math.PI * (freq * (0.5 + 3 * i / frames)) / o.sampleRate;
          v = 0.8 * Math.sin(phase);
        } else v = 0.8 * Math.sin(2 * Math.PI * freq * t);
        arr[i] = v;
      }
      data.push(arr);
    }
    const spec = normalizeSpec({
      format: o.format, bitsPerSample: o.bitsPerSample, channels: o.channels, sampleRate: o.sampleRate,
      extensible: o.extensible, info: { INAM: 'Test ' + o.shape, ISFT: 'wav-riff-inspector' }
    });
    const outSpec = Object.assign({}, spec, { frames });
    delete outSpec.extra;
    return { bytes: encodeWav(spec, data), spec: outSpec };
  }

  /** Copy of `bytes` with one deliberate defect: badMagic, truncated, blockAlign or zeroChannels. */
  function corruptWav(input, kind) {
    const out = Uint8Array.from(toBytes(input));
    const res = inspectWav(out);
    const fmtOffset = res.fmt ? res.fmt.offset : 20;
    const dv = viewOf(out);
    if (kind === 'badMagic') out.set([0x52, 0x49, 0x46, 0x58], 0);
    else if (kind === 'truncated') return out.slice(0, Math.max(12, Math.floor(out.length * 0.6)));
    else if (kind === 'blockAlign') dv.setUint16(fmtOffset + 12, dv.getUint16(fmtOffset + 12, true) + 1, true);
    else if (kind === 'zeroChannels') dv.setUint16(fmtOffset + 2, 0, true);
    else throw new RangeError('unknown corruption kind "' + kind + '"');
    return out;
  }

  /* ---------- Hex view model ---------- */

  /** Rows of `perRow` bytes from `start` for `length` bytes, each cell tagged with its region kind. */
  function hexRows(input, regions, start, length, perRow) {
    const b = toBytes(input);
    const per = perRow || 8;
    const end = Math.min(b.length, start + length);
    const rows = [];
    for (let row = start; row < end; row += per) {
      const cells = [];
      for (let i = row; i < Math.min(end, row + per); i++) {
        let kind = 'none';
        let label = '';
        for (let r = 0; r < regions.length; r++) {
          if (i >= regions[r].start && i < regions[r].end) { kind = regions[r].kind; label = regions[r].label; break; }
        }
        cells.push({ offset: i, hex: b[i].toString(16).padStart(2, '0'), ascii: b[i] >= 0x20 && b[i] < 0x7f ? String.fromCharCode(b[i]) : '.', kind, label });
      }
      rows.push({ offset: row, cells });
    }
    return rows;
  }

  /* ---------- UI ---------- */

  const GENERATOR_PRESETS = [
    { id: 'pcm16', label: 'PCM 16-bit', format: 'pcm', bitsPerSample: 16 },
    { id: 'pcm8', label: 'PCM 8-bit unsigned', format: 'pcm', bitsPerSample: 8 },
    { id: 'pcm24', label: 'PCM 24-bit', format: 'pcm', bitsPerSample: 24 },
    { id: 'pcm32', label: 'PCM 32-bit', format: 'pcm', bitsPerSample: 32 },
    { id: 'float32', label: 'Float 32-bit', format: 'float', bitsPerSample: 32 },
    { id: 'float64', label: 'Float 64-bit', format: 'float', bitsPerSample: 64 },
    { id: 'ext16', label: 'Extensible PCM 16-bit', format: 'pcm', bitsPerSample: 16, extensible: true },
    { id: 'extfloat', label: 'Extensible float 32-bit', format: 'float', bitsPerSample: 32, extensible: true }
  ];
  const MAX_FILE_BYTES = 64 * 1024 * 1024;
  const FRAME_ROWS = 8;
  let uid = 0;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function dbfs(v) {
    return v > 0 ? (20 * Math.log10(v)).toFixed(2) + ' dBFS' : '-inf dBFS';
  }

  function fmtDuration(s) {
    return s.toFixed(s < 10 ? 4 : 2) + ' s';
  }

  function mount(container, options) {
    if (typeof document === 'undefined') throw new Error('mount requires a DOM');
    const host = typeof container === 'string' ? document.getElementById(container) : container;
    if (!host) throw new Error('mount: container not found');
    const opts = Object.assign({ initial: true }, options);
    const id = 'wri' + (++uid);
    host.textContent = '';
    host.classList.add('wri-root');

    let bytes = null;
    let result = null;
    let fileName = '';

    host.append(el('h2', 'wri-title', 'WAV / RIFF Header Inspector'));
    host.append(el('p', 'wri-intro', 'Load a WAV file or generate one. Nothing leaves your browser.'));

    function field(labelText, control, name) {
      const wrap = el('div', 'wri-field');
      control.id = id + '-' + name;
      const label = el('label', 'wri-label', labelText);
      label.htmlFor = control.id;
      wrap.append(label, control);
      return wrap;
    }
    function select(items) {
      const s = el('select', 'wri-input');
      items.forEach(it => {
        const op = el('option', '', it.label);
        op.value = it.value;
        s.append(op);
      });
      return s;
    }
    function button(text, cls, handler) {
      const b = el('button', 'wri-btn' + (cls ? ' ' + cls : ''), text);
      b.type = 'button';
      b.addEventListener('click', handler);
      return b;
    }
    function table(caption, headers) {
      const wrap = el('div', 'wri-scroll');
      wrap.tabIndex = 0;
      wrap.setAttribute('role', 'region');
      wrap.setAttribute('aria-label', caption);
      const t = el('table', 'wri-table');
      t.append(el('caption', 'wri-caption', caption));
      const head = el('tr');
      headers.forEach(h => { const th = el('th', '', h); th.scope = 'col'; head.append(th); });
      const thead = el('thead');
      thead.append(head);
      const body = el('tbody');
      t.append(thead, body);
      wrap.append(t);
      return { wrap, body };
    }

    const fileInput = el('input', 'wri-input');
    fileInput.type = 'file';
    fileInput.accept = '.wav,.wave,audio/wav,audio/x-wav,audio/wave';
    host.append(field('WAV file', fileInput, 'file'));

    const gen = el('fieldset', 'wri-fieldset');
    gen.append(el('legend', 'wri-legend', 'Test WAV generator'));
    const genRow = el('div', 'wri-row');
    const presetEl = select(GENERATOR_PRESETS.map(p => ({ value: p.id, label: p.label })));
    const chanEl = select([1, 2, 3, 6].map(n => ({ value: String(n), label: n + (n === 1 ? ' channel' : ' channels') })));
    chanEl.value = '2';
    const rateEl = select([8000, 22050, 44100, 48000].map(n => ({ value: String(n), label: n + ' Hz' })));
    rateEl.value = '22050';
    const shapeEl = select([{ value: 'sine', label: 'Sine' }, { value: 'square', label: 'Square' }, { value: 'sweep', label: 'Sweep' }, { value: 'noise', label: 'Noise' }]);
    genRow.append(field('Format', presetEl, 'preset'), field('Channels', chanEl, 'chan'), field('Sample rate', rateEl, 'rate'), field('Shape', shapeEl, 'shape'));
    gen.append(genRow);
    const genActions = el('div', 'wri-actions');
    genActions.append(button('Generate WAV', '', generate));
    gen.append(genActions);
    host.append(gen);

    const bad = el('fieldset', 'wri-fieldset');
    bad.append(el('legend', 'wri-legend', 'Malformed samples'));
    const badActions = el('div', 'wri-actions');
    [['badMagic', 'Bad magic'], ['truncated', 'Truncated data'], ['blockAlign', 'Bad block align'], ['zeroChannels', 'Zero channels']].forEach(p => {
      badActions.append(button(p[1], 'wri-btn-quiet', () => {
        const base = generateTestWav({ seconds: 0.25 }).bytes;
        load(corruptWav(base, p[0]), 'broken-' + p[0] + '.wav');
      }));
    });
    bad.append(badActions);
    host.append(bad);

    const status = el('div', 'wri-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const statusTitle = el('strong', 'wri-status-title');
    const statusDetail = el('span', 'wri-status-detail');
    status.append(statusTitle, statusDetail);
    host.append(status);

    const warnList = el('ul', 'wri-warnings');
    warnList.hidden = true;
    host.append(warnList);

    host.append(el('h3', 'wri-sub', 'Header fields'));
    const fields = table('Decoded header fields', ['Field', 'Value']);
    host.append(fields.wrap);

    host.append(el('h3', 'wri-sub', 'Chunks'));
    const chunkTable = table('RIFF chunks with byte offsets', ['Chunk', 'Offset', 'Body offset', 'Size', 'Notes']);
    host.append(chunkTable.wrap);

    host.append(el('h3', 'wri-sub', 'Consistency checks'));
    const checkList = el('ul', 'wri-checks');
    host.append(checkList);

    host.append(el('h3', 'wri-sub', 'Waveform'));
    const waveRow = el('div', 'wri-row');
    const waveChan = select([{ value: 'all', label: 'All channels' }]);
    waveRow.append(field('Channel', waveChan, 'wave'));
    host.append(waveRow);
    const canvas = el('canvas', 'wri-canvas');
    canvas.width = 640;
    canvas.height = 240;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Waveform preview, no file loaded');
    host.append(canvas);

    host.append(el('h3', 'wri-sub', 'Channel statistics'));
    const stats = table('Per-channel sample statistics', ['Channel', 'Min', 'Max', 'Peak', 'RMS', 'RMS level']);
    host.append(stats.wrap);

    host.append(el('h3', 'wri-sub', 'Sample frames'));
    const frameRow = el('div', 'wri-row');
    const frameStart = el('input', 'wri-input');
    frameStart.type = 'number';
    frameStart.min = '0';
    frameStart.step = '1';
    frameStart.value = '0';
    frameRow.append(field('Start frame', frameStart, 'frame'));
    host.append(frameRow);
    const frameTable = table('Decoded sample frames (normalised -1 to 1)', ['Frame', 'Byte offset', 'Raw bytes', 'Values']);
    host.append(frameTable.wrap);

    host.append(el('h3', 'wri-sub', 'Byte map'));
    const legend = el('p', 'wri-legend-line');
    [['riff', 'RIFF header'], ['hdr', 'Chunk header'], ['fmt', 'fmt body'], ['data', 'data body'], ['fact', 'fact'], ['list', 'LIST'], ['other', 'Other'], ['pad', 'Pad']].forEach(k => {
      legend.append(el('span', 'wri-key wri-k-' + k[0], k[1]));
    });
    host.append(legend);
    const hexBox = el('pre', 'wri-hex');
    hexBox.tabIndex = 0;
    hexBox.setAttribute('aria-label', 'Annotated hexadecimal dump of the file start');
    host.append(hexBox);

    function row(tbody, cells) {
      const tr = el('tr');
      cells.forEach((c, i) => {
        const cell = el(i === 0 ? 'th' : 'td', '', String(c));
        if (i === 0) cell.scope = 'row';
        tr.append(cell);
      });
      tbody.append(tr);
    }

    function setStatus(kind, title, detail) {
      status.className = 'wri-status wri-status-' + kind;
      statusTitle.textContent = title;
      statusDetail.textContent = detail;
    }

    function render() {
      fields.body.textContent = '';
      chunkTable.body.textContent = '';
      stats.body.textContent = '';
      frameTable.body.textContent = '';
      checkList.textContent = '';
      warnList.textContent = '';
      warnList.hidden = true;
      hexBox.textContent = '';
      const r = result;
      if (r.chunks.length) {
        r.chunks.forEach(c => row(chunkTable.body, [
          safeId(c.id), c.offset + ' (' + hex(c.offset, 4) + ')', c.bodyOffset, c.size + (c.declaredSize !== c.size ? ' (declared ' + c.declaredSize + ')' : ''),
          [c.note ? 'form ' + c.note : '', c.padded ? 'pad byte' : '', c.known ? '' : 'unknown, skipped'].filter(Boolean).join(', ')
        ]));
      }
      if (!r.ok) {
        setStatus('error', 'Rejected: ' + r.error.code, r.error.message + ' (byte ' + r.error.offset + ', ' + hex(r.error.offset, 4) + ') in ' + fileName + '.');
        drawWave();
        canvas.setAttribute('aria-label', 'Waveform preview unavailable because the file was rejected');
        renderHex();
        return;
      }
      const f = r.fmt;
      const d = r.derived;
      row(fields.body, ['File', fileName + ' (' + r.size + ' bytes)']);
      row(fields.body, ['Format', f.formatName + ' (tag ' + hex(f.tag, 4) + ')']);
      row(fields.body, ['Channels', f.channels]);
      row(fields.body, ['Sample rate', f.sampleRate + ' Hz']);
      row(fields.body, ['Bits per sample', f.bitsPerSample + (f.validBits !== null ? ' (' + f.validBits + ' valid)' : '')]);
      row(fields.body, ['Byte rate', f.byteRate + ' B/s (expected ' + d.expectedByteRate + ')']);
      row(fields.body, ['Block align', f.blockAlign + ' bytes per frame']);
      if (f.channelMask !== null) row(fields.body, ['Channel mask', hex(f.channelMask, 8)]);
      row(fields.body, ['Data size', d.dataSize + ' bytes at offset ' + r.data.offset]);
      row(fields.body, ['Frames', d.frameCount]);
      row(fields.body, ['Duration', fmtDuration(d.duration)]);
      (r.info || []).forEach(e => row(fields.body, [e.name + ' (' + e.id + ')', e.value]));
      r.checks.forEach(c => {
        const li = el('li', 'wri-check ' + (c.ok ? 'wri-pass' : 'wri-fail'));
        li.append(el('strong', '', c.ok ? 'PASS ' : 'WARN '), document.createTextNode(c.label + ' - ' + c.detail));
        checkList.append(li);
      });
      r.warnings.forEach(w => warnList.append(el('li', '', 'Byte ' + w.offset + ': ' + w.message)));
      warnList.hidden = !r.warnings.length;
      if (f.decodable) {
        channelStats(bytes, r).forEach(s => row(stats.body, [
          'Channel ' + (s.channel + 1), s.min.toFixed(5), s.max.toFixed(5), s.peak.toFixed(5), s.rms.toFixed(5), dbfs(s.rms) + (s.nonFinite ? ', ' + s.nonFinite + ' non-finite skipped' : '')
        ]));
        setStatus(r.warnings.length ? 'warn' : 'ok', 'Parsed ' + f.formatName + ' audio',
          fileName + ': ' + f.channels + ' ch, ' + f.sampleRate + ' Hz, ' + f.bitsPerSample + '-bit, ' + d.frameCount + ' frames (' + fmtDuration(d.duration) + ')' + (r.warnings.length ? ', ' + r.warnings.length + ' warning(s).' : '.'));
      } else {
        setStatus('warn', 'Header parsed, samples not decodable', fileName + ': ' + f.formatName + ' is not PCM or IEEE float, so only the header is shown.');
      }
      while (waveChan.options.length > 1) waveChan.remove(1);
      for (let c = 0; c < f.channels; c++) {
        const op = el('option', '', 'Channel ' + (c + 1));
        op.value = String(c);
        waveChan.append(op);
      }
      waveChan.value = 'all';
      frameStart.max = String(Math.max(0, d.frameCount - 1));
      renderFrames();
      drawWave();
      renderHex();
    }

    function renderFrames() {
      frameTable.body.textContent = '';
      if (!result || !result.ok || !result.fmt.decodable) return;
      const start = Math.max(0, Math.floor(Number(frameStart.value) || 0));
      const dec = decodeFrames(bytes, result, start, FRAME_ROWS);
      for (let i = 0; i < dec.count; i++) {
        const off = result.data.offset + (dec.startFrame + i) * result.fmt.blockAlign;
        const raw = Array.from(bytes.subarray(off, off + result.fmt.blockAlign), v => v.toString(16).padStart(2, '0')).join(' ');
        row(frameTable.body, [dec.startFrame + i, off, raw, dec.channels.map(ch => ch[i].toFixed(5)).join('  ')]);
      }
    }

    function renderHex() {
      const r = result;
      const limit = Math.min(256, r.data ? r.data.offset + 8 : 128);
      const rows = hexRows(bytes, r.regions, 0, Math.max(64, limit), 8);
      rows.forEach(rw => {
        const line = el('span', 'wri-hex-line');
        line.append(el('span', 'wri-hex-off', rw.offset.toString(16).toUpperCase().padStart(6, '0') + '  '));
        rw.cells.forEach(c => {
          const s = el('span', 'wri-b wri-k-' + c.kind, c.hex + ' ');
          if (c.label) s.title = c.label + ' (byte ' + c.offset + ')';
          line.append(s);
        });
        line.append(el('span', 'wri-hex-ascii', ' '.repeat((8 - rw.cells.length) * 3) + ' ' + rw.cells.map(c => c.ascii).join('')));
        line.append(document.createTextNode('\n'));
        hexBox.append(line);
      });
    }

    function drawWave() {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const cs = typeof getComputedStyle === 'function' ? getComputedStyle(host) : null;
      const col = (n, fb) => (cs && cs.getPropertyValue(n).trim()) || fb;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = col('--wri-panel', '#111a27');
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (!result || !result.ok || !result.fmt.decodable || !result.derived.frameCount) {
        ctx.fillStyle = col('--wri-muted', '#94a3b8');
        ctx.font = '16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('No waveform', canvas.width / 2, canvas.height / 2);
        return;
      }
      const sel = waveChan.value;
      const chans = sel === 'all' ? Array.from({ length: Math.min(8, result.fmt.channels) }, (_, i) => i) : [Number(sel)];
      const lane = canvas.height / chans.length;
      chans.forEach((ch, li) => {
        const mid = lane * li + lane / 2;
        const half = lane / 2 - 4;
        ctx.fillStyle = col('--wri-line', '#334155');
        ctx.fillRect(0, mid, canvas.width, 1);
        const pk = waveformPeaks(bytes, result, canvas.width, ch);
        ctx.fillStyle = col('--wri-accent', '#38bdf8');
        for (let x = 0; x < canvas.width; x++) {
          const hi = Math.max(-1, Math.min(1, pk.max[x]));
          const lo = Math.max(-1, Math.min(1, pk.min[x]));
          const y1 = mid - hi * half;
          ctx.fillRect(x, y1, 1, Math.max(1, (mid - lo * half) - y1));
        }
      });
      canvas.setAttribute('aria-label', 'Waveform of ' + (sel === 'all' ? chans.length + ' channel(s)' : 'channel ' + (Number(sel) + 1)) + ', ' + result.derived.frameCount + ' frames, ' + fmtDuration(result.derived.duration));
    }

    function load(data, name) {
      bytes = toBytes(data);
      fileName = name || 'untitled.wav';
      result = inspectWav(bytes);
      render();
      return result;
    }

    function generate() {
      const p = GENERATOR_PRESETS.filter(x => x.id === presetEl.value)[0];
      const g = generateTestWav({
        format: p.format, bitsPerSample: p.bitsPerSample, extensible: !!p.extensible,
        channels: Number(chanEl.value), sampleRate: Number(rateEl.value), shape: shapeEl.value, seconds: 0.5
      });
      return load(g.bytes, 'generated-' + p.id + '-' + chanEl.value + 'ch-' + rateEl.value + '.wav');
    }

    function readFile(file) {
      if (file.size > MAX_FILE_BYTES) {
        setStatus('error', 'File too large', file.name + ' is ' + file.size + ' bytes; the limit is ' + MAX_FILE_BYTES + '.');
        return;
      }
      const done = buf => load(new Uint8Array(buf), file.name);
      if (file.arrayBuffer) file.arrayBuffer().then(done, () => setStatus('error', 'Read failed', 'The file could not be read.'));
      else {
        const fr = new FileReader();
        fr.onload = () => done(fr.result);
        fr.onerror = () => setStatus('error', 'Read failed', 'The file could not be read.');
        fr.readAsArrayBuffer(file);
      }
    }

    fileInput.addEventListener('change', () => { if (fileInput.files && fileInput.files[0]) readFile(fileInput.files[0]); });
    waveChan.addEventListener('change', drawWave);
    frameStart.addEventListener('input', renderFrames);

    setStatus('idle', 'No file loaded', 'Choose a WAV file or press Generate WAV.');
    drawWave();
    if (opts.initial) generate();

    return {
      load, generate,
      getResult: () => result,
      destroy() { host.textContent = ''; host.classList.remove('wri-root'); }
    };
  }

  const API = {
    WavError, inspectWav, parseWav, normalizeSpec, encodeWavHeader, encodeWav, encodeSamples,
    decodeFrames, channelStats, waveformPeaks, generateTestWav, corruptWav, hexRows, mulberry32,
    makeReader, buildRegions, GENERATOR_PRESETS, FORMAT_NAMES, mount
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') window.WavRiffInspector = API;
}());

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeFlacFrameInspector = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createBitReader(bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var bitPos = 0;

    function readBits(n) {
      var val = 0;
      for (var i = 0; i < n; i++) {
        var byteIdx = bitPos >> 3;
        if (byteIdx >= b.length) throw new RangeError('Unexpected EOF in BitReader');
        var bit = (b[byteIdx] >> (7 - (bitPos & 7))) & 1;
        val = (val << 1) | bit;
        bitPos++;
      }
      return val >>> 0;
    }

    function readUnary() {
      var zeros = 0;
      while (readBits(1) === 0) {
        zeros++;
      }
      return zeros;
    }

    function alignToByte() {
      var rem = bitPos & 7;
      if (rem !== 0) bitPos += 8 - rem;
    }

    return {
      readBits: readBits,
      readUnary: readUnary,
      alignToByte: alignToByte,
      getBitPos: function () { return bitPos; }
    };
  }

  function crc8Flac(bytes) {
    var crc = 0;
    for (var i = 0; i < bytes.length; i++) {
      crc ^= bytes[i];
      for (var b = 0; b < 8; b++) {
        crc = (crc & 0x80) ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
      }
    }
    return crc;
  }

  function crc16Flac(bytes) {
    var crc = 0;
    for (var i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] << 8;
      for (var b = 0; b < 8; b++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x8005) & 0xffff : (crc << 1) & 0xffff;
      }
    }
    return crc;
  }

  function zigzagDecode(u) {
    return (u >>> 1) ^ -(u & 1);
  }

  function decodeRiceResiduals(bytes, count, param) {
    var reader = createBitReader(bytes);
    var out = new Int32Array(count);
    for (var i = 0; i < count; i++) {
      var q = reader.readUnary();
      var r = param > 0 ? reader.readBits(param) : 0;
      var u = (q << param) | r;
      out[i] = zigzagDecode(u);
    }
    return out;
  }

  function parseFlacStreamInfo(bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b.length < 42) {
      return { ok: false, error: 'Truncated FLAC stream (< 42 bytes)' };
    }
    var magic = String.fromCharCode(b[0], b[1], b[2], b[3]);
    if (magic !== 'fLaC') {
      return { ok: false, error: 'Missing fLaC magic header' };
    }

    var blockHeader = b[4];
    var isLast = Boolean(blockHeader & 0x80);
    var blockType = blockHeader & 0x7f;
    var blockLen = (b[5] << 16) | (b[6] << 8) | b[7];
    if (blockType !== 0 || blockLen < 34) {
      return { ok: false, error: 'First metadata block is not valid STREAMINFO' };
    }

    var reader = createBitReader(b.subarray(8, 42));
    var minBlockSize = reader.readBits(16);
    var maxBlockSize = reader.readBits(16);
    var minFrameSize = reader.readBits(24);
    var maxFrameSize = reader.readBits(24);
    var sampleRate = reader.readBits(20);
    var channels = reader.readBits(3) + 1;
    var bitsPerSample = reader.readBits(5) + 1;
    var totalSamplesHi = reader.readBits(4);
    var totalSamplesLo = reader.readBits(32);
    var totalSamples = totalSamplesHi * 0x100000000 + totalSamplesLo;

    return {
      ok: true,
      isLast: isLast,
      minBlockSize: minBlockSize,
      maxBlockSize: maxBlockSize,
      minFrameSize: minFrameSize,
      maxFrameSize: maxFrameSize,
      sampleRate: sampleRate,
      channels: channels,
      bitsPerSample: bitsPerSample,
      totalSamples: totalSamples
    };
  }

  function createSyntheticFlacHeader() {
    var buf = new Uint8Array(42);
    buf.set([0x66, 0x4c, 0x61, 0x43], 0); // fLaC
    buf[4] = 0x80; // isLast=1, type=0 (STREAMINFO)
    buf[7] = 34;   // length=34
    // minBlockSize=4096, maxBlockSize=4096
    buf[8] = 0x10; buf[9] = 0x00;
    buf[10] = 0x10; buf[11] = 0x00;
    // sampleRate=44100 (0x0AC44), channels=2 (1), bps=16 (15)
    // 20 bits: 0000 1010 1100 0100 0100 -> bytes 18..20
    buf[18] = 0x0a;
    buf[19] = 0xc4;
    buf[20] = 0x42; // 0100 (low 4 of sr) + 001 (ch-1=1) + 0 (top of bps-1)
    buf[21] = 0xf0; // 1111 (low 4 of bps-1=15) + 0000 (totalSamplesHi)
    buf[25] = 0x44; // totalSamplesLo = 68
    return buf;
  }

  var modalEl = null;

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'ffi-modal is-open';
    modalEl.innerHTML =
      '<div class="ffi-dialog" role="dialog" aria-modal="true" aria-label="FLAC Frame Inspector">' +
      '  <div class="ffi-header">' +
      '    <h2>FLAC STREAMINFO, Rice Residual &amp; CRC-16 Inspector</h2>' +
      '    <button type="button" class="ffi-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <pre id="ffi-out"></pre>' +
      '</div>';

    document.body.appendChild(modalEl);

    var sample = createSyntheticFlacHeader();
    var info = parseFlacStreamInfo(sample);
    modalEl.querySelector('#ffi-out').textContent = JSON.stringify(info, null, 2);
    modalEl.querySelector('.ffi-close').addEventListener('click', closeModal);
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    createBitReader: createBitReader,
    crc8Flac: crc8Flac,
    crc16Flac: crc16Flac,
    zigzagDecode: zigzagDecode,
    decodeRiceResiduals: decodeRiceResiduals,
    parseFlacStreamInfo: parseFlacStreamInfo,
    createSyntheticFlacHeader: createSyntheticFlacHeader,
    openModal: openModal,
    closeModal: closeModal
  };
});

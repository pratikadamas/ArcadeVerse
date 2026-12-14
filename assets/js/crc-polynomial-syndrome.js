(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CrcPolynomialSyndrome = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PRESETS = {
    'CRC-8': { width: 8, poly: 0x07, init: 0x00, refIn: false, refOut: false, xorOut: 0x00 },
    'CRC-16/CCITT-FALSE': { width: 16, poly: 0x1021, init: 0xffff, refIn: false, refOut: false, xorOut: 0x0000 },
    'CRC-16/MODBUS': { width: 16, poly: 0x8005, init: 0xffff, refIn: true, refOut: true, xorOut: 0x0000 },
    'CRC-32': { width: 32, poly: 0x04c11db7, init: 0xffffffff, refIn: true, refOut: true, xorOut: 0xffffffff }
  };

  function reflectBits(val, width) {
    let out = 0;
    for (let i = 0; i < width; i++) {
      if ((val >>> i) & 1) out |= 1 << (width - 1 - i);
    }
    return out >>> 0;
  }

  function buildTable(preset) {
    const { width, poly } = preset;
    const mask = width === 32 ? 0xffffffff : ((1 << width) - 1) >>> 0;
    const topBit = (1 << (width - 1)) >>> 0;
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let crc = (i << (width - 8)) >>> 0;
      for (let b = 0; b < 8; b++) {
        crc = (crc & topBit) !== 0 ? (((crc << 1) ^ poly) & mask) >>> 0 : ((crc << 1) & mask) >>> 0;
      }
      table[i] = crc >>> 0;
    }
    return table;
  }

  function computeCrc(bytes, preset) {
    const { width, poly, init, refIn, refOut, xorOut } = preset;
    const mask = width === 32 ? 0xffffffff : ((1 << width) - 1) >>> 0;
    const topBit = (1 << (width - 1)) >>> 0;
    let crc = init >>> 0;

    for (let i = 0; i < bytes.length; i++) {
      const byte = refIn ? reflectBits(bytes[i] & 0xff, 8) : (bytes[i] & 0xff);
      crc = (crc ^ ((byte << (width - 8)) >>> 0)) & mask;
      for (let b = 0; b < 8; b++) {
        crc = (crc & topBit) !== 0 ? (((crc << 1) ^ poly) & mask) >>> 0 : ((crc << 1) & mask) >>> 0;
      }
    }
    if (refOut) crc = reflectBits(crc, width);
    return ((crc ^ xorOut) & mask) >>> 0;
  }

  function flipBit(bytes, bitIndex) {
    const copy = Uint8Array.from(bytes);
    const byteIdx = Math.floor(bitIndex / 8);
    const bitOffset = 7 - (bitIndex % 8);
    if (byteIdx >= 0 && byteIdx < copy.length) {
      copy[byteIdx] ^= 1 << bitOffset;
    }
    return copy;
  }

  var _modal = null;
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-crc-lab-modal';
    _modal.innerHTML = '<div class="av-crc-lab"><div class="av-crc-lab-head"><h2 class="av-crc-lab-title">CRC-8 / 16 / 32 Polynomial &amp; Bit-Flip Syndrome Lab</h2><button class="av-crc-lab-close" aria-label="Close">x</button></div><div class="av-crc-lab-body"><div class="av-crc-lab-controls"><input class="av-crc-lab-input" id="av-crc-txt" value="123456789"><button class="av-crc-lab-btn" id="av-crc-run">Compute &amp; Flip Bit #13</button></div><pre class="av-crc-lab-out" id="av-crc-out"></pre></div><div class="av-crc-lab-stats"><span>GF(2) Polynomial Arithmetic</span><span>256-Entry Table Support</span></div></div>';
    document.body.appendChild(_modal);
    _modal.querySelector('.av-crc-lab-close').addEventListener('click', closeModal);
    function update() {
      var str = _modal.querySelector('#av-crc-txt').value || '';
      var bytes = new Uint8Array(str.length);
      for (var i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 0xff;
      var lines = Object.keys(PRESETS).map(function (name) {
        var orig = computeCrc(bytes, PRESETS[name]);
        var flip = computeCrc(flipBit(bytes, 13), PRESETS[name]);
        return name + ': 0x' + orig.toString(16) + ' | bit13-flip: 0x' + flip.toString(16);
      });
      _modal.querySelector('#av-crc-out').textContent = lines.join('\n');
    }
    _modal.querySelector('#av-crc-run').addEventListener('click', update);
    update();
  }

  return { PRESETS, reflectBits, buildTable, computeCrc, flipBit, openModal, closeModal };
}));

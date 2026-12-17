/* ============================================================================
 * ArcadeVerse — Pure-JS ZIP EOCD, Central Directory & IEEE CRC-32 Inspector
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeZipEocdInspector = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildStoreZip(filename, dataBytes) {
    const nameBytes = new TextEncoder().encode(filename);
    const crc = crc32(dataBytes);
    const lfhLen = 30 + nameBytes.length;
    const cdLen = 46 + nameBytes.length;
    const eocdLen = 22;
    const out = new Uint8Array(lfhLen + dataBytes.length + cdLen + eocdLen);
    const dv = new DataView(out.buffer);

    // Local File Header
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, dataBytes.length, true);
    dv.setUint32(22, dataBytes.length, true);
    dv.setUint16(26, nameBytes.length, true);
    out.set(nameBytes, 30);
    out.set(dataBytes, lfhLen);

    // Central Directory
    const cdOff = lfhLen + dataBytes.length;
    dv.setUint32(cdOff, 0x02014b50, true);
    dv.setUint16(cdOff + 4, 20, true);
    dv.setUint16(cdOff + 6, 20, true);
    dv.setUint32(cdOff + 16, crc, true);
    dv.setUint32(cdOff + 20, dataBytes.length, true);
    dv.setUint32(cdOff + 24, dataBytes.length, true);
    dv.setUint16(cdOff + 28, nameBytes.length, true);
    dv.setUint32(cdOff + 42, 0, true);
    out.set(nameBytes, cdOff + 46);

    // EOCD
    const eocdOff = cdOff + cdLen;
    dv.setUint32(eocdOff, 0x06054b50, true);
    dv.setUint16(eocdOff + 8, 1, true);
    dv.setUint16(eocdOff + 10, 1, true);
    dv.setUint32(eocdOff + 12, cdLen, true);
    dv.setUint32(eocdOff + 16, cdOff, true);
    return out;
  }

  function parseZip(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocdOff = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocdOff = i;
        break;
      }
    }
    if (eocdOff === -1) throw new Error('ZIP EOCD signature not found');

    const totalEntries = dv.getUint16(eocdOff + 10, true);
    const cdOffset = dv.getUint32(eocdOff + 16, true);
    const entries = [];
    const td = new TextDecoder();
    let off = cdOffset;

    for (let i = 0; i < totalEntries && off + 46 <= eocdOff; i++) {
      if (dv.getUint32(off, true) !== 0x02014b50) throw new Error('Invalid Central Directory signature');
      const expectedCrc = dv.getUint32(off + 16, true);
      const compSize = dv.getUint32(off + 20, true);
      const nameLen = dv.getUint16(off + 28, true);
      const extraLen = dv.getUint16(off + 30, true);
      const commentLen = dv.getUint16(off + 32, true);
      const localOffset = dv.getUint32(off + 42, true);
      const name = td.decode(bytes.slice(off + 46, off + 46 + nameLen));

      const lfhNameLen = dv.getUint16(localOffset + 26, true);
      const lfhExtraLen = dv.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lfhNameLen + lfhExtraLen;
      const actualCrc = crc32(bytes.slice(dataStart, dataStart + compSize));

      entries.push({ name, compSize, expectedCrc, actualCrc, crcValid: expectedCrc === actualCrc });
      off += 46 + nameLen + extraLen + commentLen;
    }

    return { eocdOffset: eocdOff, cdOffset, entries };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadeZipEocdInspector: container not found');
    el.classList.add('av-zip-lab');
    el.innerHTML = `<pre class="av-zip-output">ZIP EOCD &amp; CRC-32 Inspector Ready</pre>`;
    return { crc32, buildStoreZip, parseZip };
  }

  return { crc32, buildStoreZip, parseZip, mount };
});

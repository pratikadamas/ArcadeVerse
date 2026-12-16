/* ============================================================================
 * ArcadeVerse — Pure-JS MongoDB BSON Binary Document & ObjectId Dissector
 * Pure Vanilla JS/DOM/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BsonDocumentInspector = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function decodeObjectIdTimestamp(hex24) {
    if (!/^[0-9a-fA-F]{24}$/.test(hex24)) {
      throw new Error('Invalid 24-char ObjectId hex string');
    }
    const sec = parseInt(hex24.slice(0, 8), 16);
    return new Date(sec * 1000);
  }

  function encodeBson(obj) {
    const chunks = [];
    const te = new TextEncoder();

    function writeInt32LE(val) {
      const b = new Uint8Array(4);
      new DataView(b.buffer).setInt32(0, val, true);
      return b;
    }

    for (const [key, val] of Object.entries(obj)) {
      const keyBytes = te.encode(key);
      if (typeof val === 'number' && Number.isInteger(val)) {
        chunks.push(new Uint8Array([0x10]), keyBytes, new Uint8Array([0x00]), writeInt32LE(val));
      } else if (typeof val === 'boolean') {
        chunks.push(new Uint8Array([0x08]), keyBytes, new Uint8Array([0x00, val ? 1 : 0]));
      } else if (typeof val === 'string') {
        const strBytes = te.encode(val);
        chunks.push(new Uint8Array([0x02]), keyBytes, new Uint8Array([0x00]), writeInt32LE(strBytes.length + 1), strBytes, new Uint8Array([0x00]));
      }
    }

    const bodyLen = chunks.reduce((s, c) => s + c.length, 0);
    const totalLen = 4 + bodyLen + 1;
    const out = new Uint8Array(totalLen);
    new DataView(out.buffer).setInt32(0, totalLen, true);
    let off = 4;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    out[off] = 0x00;
    return out;
  }

  function decodeBson(bytes) {
    if (bytes.length < 5) throw new Error('BSON buffer too short');
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const totalLen = dv.getInt32(0, true);
    if (totalLen > bytes.length || totalLen < 5) {
      throw new Error('Truncated or invalid BSON document length');
    }

    const td = new TextDecoder();
    const out = {};
    let off = 4;
    while (off < totalLen - 1) {
      const type = bytes[off++];
      if (type === 0x00) break;
      const nul = bytes.indexOf(0x00, off);
      if (nul === -1) throw new Error('Unterminated BSON key C-string');
      const key = td.decode(bytes.slice(off, nul));
      off = nul + 1;

      if (type === 0x10) {
        out[key] = dv.getInt32(off, true);
        off += 4;
      } else if (type === 0x08) {
        out[key] = bytes[off++] !== 0;
      } else if (type === 0x02) {
        const slen = dv.getInt32(off, true);
        off += 4;
        out[key] = td.decode(bytes.slice(off, off + slen - 1));
        off += slen;
      } else {
        throw new Error(`Unsupported BSON type: 0x${type.toString(16)}`);
      }
    }
    return out;
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('BsonDocumentInspector: container not found');

    el.classList.add('av-bson-lab');
    el.innerHTML = `<pre class="av-bson-output"></pre>`;
    const sample = { game: 'ArcadeVerse', fps: 60, active: true };
    const bin = encodeBson(sample);
    const hex = Array.from(bin).map((b) => b.toString(16).padStart(2, '0')).join(' ');
    el.querySelector('.av-bson-output').textContent = `BSON (${bin.length}B): ${hex}\nDecoded: ${JSON.stringify(decodeBson(bin))}`;
    return { bin };
  }

  return { decodeObjectIdTimestamp, encodeBson, decodeBson, mount };
});

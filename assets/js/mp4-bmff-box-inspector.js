/* ============================================================================
 * ArcadeVerse — ISO BMFF / MP4 Atom Box Hierarchy (ftyp, moov, trak, stbl)
 * Pure Vanilla JS/DOM/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Mp4BmffBoxInspector = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const CONTAINER_BOXES = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'udta']);

  function readFourCC(bytes, offset) {
    return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
  }

  function parseBoxes(bytes, start = 0, end = bytes.length, depth = 0) {
    if (depth > 16) throw new Error('Max ISO BMFF container depth exceeded');
    const boxes = [];
    let off = start;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    while (off + 8 <= end) {
      let size = dv.getUint32(off, false);
      const type = readFourCC(bytes, off + 4);
      let headerSize = 8;

      if (size === 1) {
        if (off + 16 > end) throw new Error(`Truncated 64-bit largesize box: ${type}`);
        const hi = dv.getUint32(off + 8, false);
        const lo = dv.getUint32(off + 12, false);
        size = hi * 4294967296 + lo;
        headerSize = 16;
      } else if (size === 0) {
        size = end - off;
      }

      if (size < headerSize || off + size > end) {
        throw new Error(`Invalid or truncated box ${type} (size=${size})`);
      }

      const box = { type, offset: off, size, headerSize };
      if (CONTAINER_BOXES.has(type)) {
        box.children = parseBoxes(bytes, off + headerSize, off + size, depth + 1);
      }
      boxes.push(box);
      off += size;
    }
    return boxes;
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('Mp4BmffBoxInspector: container not found');

    el.classList.add('av-mp4-lab');
    el.innerHTML = `<pre class="av-mp4-output"></pre>`;
    const sample = new Uint8Array([
      0, 0, 0, 16, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0,
      0, 0, 0, 8, 0x6d, 0x6f, 0x6f, 0x76
    ]);
    el.querySelector('.av-mp4-output').textContent = JSON.stringify(parseBoxes(sample), null, 2);
    return { sample };
  }

  return { parseBoxes, mount };
});

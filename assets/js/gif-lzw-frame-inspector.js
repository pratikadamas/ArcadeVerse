/* ============================================================================
 * ArcadeVerse — Pure-JS GIF89a Color Table, GCE & LZW Frame Dissector
 * Pure Vanilla JS/DOM/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GifLzwFrameInspector = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function parseGifHeader(bytes) {
    if (bytes.length < 13) throw new Error('GIF buffer too short');
    const sig = String.fromCharCode(...bytes.slice(0, 6));
    if (sig !== 'GIF87a' && sig !== 'GIF89a') {
      throw new Error(`Invalid GIF signature: ${sig}`);
    }
    const width = bytes[6] | (bytes[7] << 8);
    const height = bytes[8] | (bytes[9] << 8);
    const packed = bytes[10];
    const hasGct = (packed & 0x80) !== 0;
    const gctSize = hasGct ? (1 << ((packed & 0x07) + 1)) : 0;
    const bgColorIndex = bytes[11];

    let off = 13;
    const gct = [];
    if (hasGct) {
      for (let i = 0; i < gctSize; i++) {
        gct.push([bytes[off], bytes[off + 1], bytes[off + 2]]);
        off += 3;
      }
    }

    const frames = [];
    let currentGce = { disposal: 0, delayCs: 0, transparentIndex: null };

    while (off < bytes.length) {
      const intro = bytes[off++];
      if (intro === 0x3b) break; // Trailer
      if (intro === 0x21) {
        const label = bytes[off++];
        if (label === 0xf9 && bytes[off] === 4) {
          const gcePacked = bytes[off + 1];
          currentGce = {
            disposal: (gcePacked >> 2) & 0x07,
            delayCs: bytes[off + 2] | (bytes[off + 3] << 8),
            transparentIndex: (gcePacked & 0x01) !== 0 ? bytes[off + 4] : null
          };
          off += 5;
          if (bytes[off] === 0) off++;
        } else {
          while (off < bytes.length && bytes[off] !== 0) {
            off += bytes[off] + 1;
          }
          off++;
        }
      } else if (intro === 0x2c) {
        const left = bytes[off] | (bytes[off + 1] << 8);
        const top = bytes[off + 2] | (bytes[off + 3] << 8);
        const fw = bytes[off + 4] | (bytes[off + 5] << 8);
        const fh = bytes[off + 6] | (bytes[off + 7] << 8);
        const lctPacked = bytes[off + 8];
        off += 9;
        if ((lctPacked & 0x80) !== 0) {
          const lctCount = 1 << ((lctPacked & 0x07) + 1);
          off += lctCount * 3;
        }
        const minCodeSize = bytes[off++];
        const subBlocks = [];
        while (off < bytes.length && bytes[off] !== 0) {
          const len = bytes[off++];
          subBlocks.push(bytes.slice(off, off + len));
          off += len;
        }
        off++;
        frames.push({ left, top, width: fw, height: fh, minCodeSize, gce: currentGce, subBlockCount: subBlocks.length });
        currentGce = { disposal: 0, delayCs: 0, transparentIndex: null };
      } else {
        break;
      }
    }

    return { signature: sig, width, height, gctSize, gct, bgColorIndex, frames };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('GifLzwFrameInspector: container not found');
    el.classList.add('av-gif-lab');
    el.innerHTML = `<pre class="av-gif-output"></pre>`;
    const sample = new Uint8Array([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0x80, 0, 0,
      0, 0, 0, 255, 255, 255,
      0x21, 0xf9, 0x04, 0x04, 10, 0, 0, 0,
      0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0,
      2, 2, 0x44, 0x01, 0, 0x3b
    ]);
    el.querySelector('.av-gif-output').textContent = JSON.stringify(parseGifHeader(sample), null, 2);
    return { sample };
  }

  return { parseGifHeader, mount };
});

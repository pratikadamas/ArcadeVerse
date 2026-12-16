/* ============================================================================
 * ArcadeVerse — Pure-JS RFC 1924 / Adobe Ascii85 (<~ ~>) Codec & Diff Lab
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeAscii85Base85Lab = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function encodeAscii85(bytes) {
    const src = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(String(bytes));
    let out = '<~';
    for (let i = 0; i < src.length; i += 4) {
      const rem = Math.min(4, src.length - i);
      if (rem === 4 && src[i] === 0 && src[i + 1] === 0 && src[i + 2] === 0 && src[i + 3] === 0) {
        out += 'z';
        continue;
      }
      let val = 0;
      for (let j = 0; j < 4; j++) {
        val = val * 256 + (j < rem ? src[i + j] : 0);
      }
      const chars = new Array(5);
      for (let k = 4; k >= 0; k--) {
        chars[k] = String.fromCharCode((val % 85) + 33);
        val = Math.floor(val / 85);
      }
      out += chars.slice(0, rem + 1).join('');
    }
    return out + '~>';
  }

  function decodeAscii85(str) {
    let s = String(str || '').trim();
    if (s.startsWith('<~')) s = s.slice(2);
    if (s.endsWith('~>')) s = s.slice(0, -2);
    s = s.replace(/\s+/g, '');

    const out = [];
    let tuple = [];
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === 'z') {
        if (tuple.length !== 0) throw new Error('Invalid z inside Ascii85 tuple');
        out.push(0, 0, 0, 0);
        continue;
      }
      const code = ch.charCodeAt(0);
      if (code < 33 || code > 117) throw new Error(`Invalid Ascii85 character: ${ch}`);
      tuple.push(code - 33);
      if (tuple.length === 5) {
        let val = 0;
        for (const d of tuple) val = val * 85 + d;
        out.push((val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff);
        tuple = [];
      }
    }

    if (tuple.length > 0) {
      if (tuple.length === 1) throw new Error('Invalid 1-char Ascii85 trailing tuple');
      const pad = 5 - tuple.length;
      for (let k = 0; k < pad; k++) tuple.push(84);
      let val = 0;
      for (const d of tuple) val = val * 85 + d;
      const bytes = [(val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff];
      for (let k = 0; k < 4 - pad; k++) out.push(bytes[k]);
    }
    return new Uint8Array(out);
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadeAscii85Base85Lab: container not found');
    el.classList.add('av-a85-lab');
    el.innerHTML = `<pre class="av-a85-output"></pre>`;
    const encoded = encodeAscii85(new TextEncoder().encode('ArcadeVerse'));
    el.querySelector('.av-a85-output').textContent = `Encoded: ${encoded}`;
    return { encoded };
  }

  return { encodeAscii85, decodeAscii85, mount };
});

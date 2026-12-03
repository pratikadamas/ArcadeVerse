/**
 * lz77-window-lab.js
 * Deterministic LZ77 Sliding-Window Compressor & Token Stream Visualizer.
 * Pure Vanilla JS / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

class LZ77Codec {
  constructor(searchWindow = 32, lookahead = 16) {
    this.searchWindow = searchWindow;
    this.lookahead = lookahead;
  }

  encode(input) {
    const tokens = [];
    let pos = 0;
    while (pos < input.length) {
      let bestOffset = 0;
      let bestLen = 0;
      const start = Math.max(0, pos - this.searchWindow);
      const maxLen = Math.min(this.lookahead, input.length - pos);

      for (let j = start; j < pos; j++) {
        let len = 0;
        while (len < maxLen && input[j + len] === input[pos + len]) {
          len++;
        }
        if (len > bestLen) {
          bestLen = len;
          bestOffset = pos - j;
        }
      }

      const nextPos = pos + bestLen;
      const nextChar = nextPos < input.length ? input[nextPos] : '';
      tokens.push({ offset: bestOffset, length: bestLen, nextChar, pos });
      pos = nextPos + (nextChar ? 1 : 0);
    }
    return tokens;
  }

  decode(tokens) {
    let out = '';
    for (const tok of tokens) {
      if (tok.length > 0 && tok.offset > 0) {
        const start = out.length - tok.offset;
        for (let i = 0; i < tok.length; i++) {
          out += out[start + i];
        }
      }
      if (tok.nextChar) out += tok.nextChar;
    }
    return out;
  }
}

class LZ77WindowLab {
  constructor(containerId = 'lz77-window-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this.codec = new LZ77Codec(32, 16);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { LZ77Codec, LZ77WindowLab };
}
if (typeof window !== 'undefined') {
  window.LZ77Codec = LZ77Codec;
  window.LZ77WindowLab = LZ77WindowLab;
}

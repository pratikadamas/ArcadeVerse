(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Blake2sCompressionLab = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const IV = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);

  const SIGMA = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
    [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],
    [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
    [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],
    [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
    [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],
    [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
    [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],
    [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0]
  ];

  function rotr(v, n) {
    return ((v >>> n) | (v << (32 - n))) >>> 0;
  }

  function gMix(v, a, b, c, d, x, y) {
    v[a] = (v[a] + v[b] + x) >>> 0;
    v[d] = rotr(v[d] ^ v[a], 16);
    v[c] = (v[c] + v[d]) >>> 0;
    v[b] = rotr(v[b] ^ v[c], 12);
    v[a] = (v[a] + v[b] + y) >>> 0;
    v[d] = rotr(v[d] ^ v[a], 8);
    v[c] = (v[c] + v[d]) >>> 0;
    v[b] = rotr(v[b] ^ v[c], 7);
  }

  function compress(h, m, tLow, tHigh, lastBlock) {
    const v = new Uint32Array(16);
    for (let i = 0; i < 8; i++) {
      v[i] = h[i];
      v[i + 8] = IV[i];
    }
    v[12] ^= tLow >>> 0;
    v[13] ^= tHigh >>> 0;
    if (lastBlock) v[14] ^= 0xffffffff;

    for (let r = 0; r < 10; r++) {
      const s = SIGMA[r];
      gMix(v, 0, 4, 8, 12, m[s[0]], m[s[1]]);
      gMix(v, 1, 5, 9, 13, m[s[2]], m[s[3]]);
      gMix(v, 2, 6, 10, 14, m[s[4]], m[s[5]]);
      gMix(v, 3, 7, 11, 15, m[s[6]], m[s[7]]);
      gMix(v, 0, 5, 10, 15, m[s[8]], m[s[9]]);
      gMix(v, 1, 6, 11, 12, m[s[10]], m[s[11]]);
      gMix(v, 2, 7, 8, 13, m[s[12]], m[s[13]]);
      gMix(v, 3, 4, 9, 14, m[s[14]], m[s[15]]);
    }

    for (let i = 0; i < 8; i++) {
      h[i] = (h[i] ^ v[i] ^ v[i + 8]) >>> 0;
    }
  }

  function blake2sHex(bytes, outLen = 32, key = new Uint8Array(0)) {
    const h = new Uint32Array(IV);
    h[0] ^= 0x01010000 ^ (key.length << 8) ^ outLen;
    const input = key.length > 0 ? (() => {
      const buf = new Uint8Array(64 + bytes.length);
      buf.set(key, 0);
      buf.set(bytes, 64);
      return buf;
    })() : bytes;

    let offset = 0;
    let t = 0;
    while (input.length - offset > 64) {
      const m = new Uint32Array(16);
      for (let i = 0; i < 16; i++) {
        const p = offset + i * 4;
        m[i] = input[p] | (input[p + 1] << 8) | (input[p + 2] << 16) | (input[p + 3] << 24);
      }
      t += 64;
      compress(h, m, t, 0, false);
      offset += 64;
    }

    const last = new Uint8Array(64);
    last.set(input.subarray(offset));
    const mLast = new Uint32Array(16);
    for (let i = 0; i < 16; i++) {
      const p = i * 4;
      mLast[i] = last[p] | (last[p + 1] << 8) | (last[p + 2] << 16) | (last[p + 3] << 24);
    }
    t += input.length - offset;
    compress(h, mLast, t, 0, true);

    const out = new Uint8Array(outLen);
    for (let i = 0; i < outLen; i++) {
      out[i] = (h[i >> 2] >>> ((i & 3) * 8)) & 0xff;
    }
    return Array.from(out).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  var _modal = null;
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-blake2s-lab-modal';
    _modal.innerHTML = '<div class="av-blake2s-lab"><div class="av-blake2s-lab-head"><h2 class="av-blake2s-lab-title">RFC 7693 BLAKE2s Quarter-Round Digest Lab</h2><button class="av-blake2s-lab-close" aria-label="Close">x</button></div><div class="av-blake2s-lab-body"><input class="av-blake2s-lab-input" id="av-b2-msg" value="abc"><pre class="av-blake2s-lab-out" id="av-b2-out"></pre></div><div class="av-blake2s-lab-stats"><span>10-Round ARX Mixing</span><span>32-Byte RFC 7693 Digest</span></div></div>';
    document.body.appendChild(_modal);
    _modal.querySelector('.av-blake2s-lab-close').addEventListener('click', closeModal);
    var inp = _modal.querySelector('#av-b2-msg');
    var out = _modal.querySelector('#av-b2-out');
    function update() {
      var s = inp.value || '';
      var bytes = new TextEncoder ? new TextEncoder().encode(s) : new Uint8Array([]);
      out.textContent = 'BLAKE2s-256("' + s + '") =\n' + blake2sHex(bytes, 32);
    }
    inp.addEventListener('input', update);
    update();
  }

  return { IV, SIGMA, gMix, blake2sHex, openModal, closeModal };
}));

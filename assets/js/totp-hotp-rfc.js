/* ============================================================================
 * ArcadeVerse — Pure-JS RFC 4226 HOTP / RFC 6238 TOTP HMAC-SHA1 Verifier
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTotpHotpRfc = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function rotl(n, s) {
    return (n << s) | (n >>> (32 - s));
  }

  function sha1(bytes) {
    const msg = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(String(bytes));
    const ml = msg.length;
    const total = ((ml + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(total);
    buf.set(msg);
    buf[ml] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(total - 4, (ml * 8) >>> 0, false);
    dv.setUint32(total - 8, Math.floor((ml * 8) / 4294967296), false);

    let h0 = 0x67452301;
    let h1 = 0xefcdab89;
    let h2 = 0x98badcfe;
    let h3 = 0x10325476;
    let h4 = 0xc3d2e1f0;
    const w = new Uint32Array(80);

    for (let i = 0; i < total; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + t * 4, false);
      for (let t = 16; t < 80; t++) w[t] = rotl(w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16], 1);

      let a = h0, b = h1, c = h2, d = h3, e = h4;
      for (let t = 0; t < 80; t++) {
        let f, k;
        if (t < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (t < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (t < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
        else { f = b ^ c ^ d; k = 0xca62c1d6; }
        const temp = (rotl(a, 5) + f + e + k + w[t]) >>> 0;
        e = d; d = c; c = rotl(b, 30) >>> 0; b = a; a = temp;
      }
      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
    }

    const out = new Uint8Array(20);
    const odw = new DataView(out.buffer);
    odw.setUint32(0, h0, false);
    odw.setUint32(4, h1, false);
    odw.setUint32(8, h2, false);
    odw.setUint32(12, h3, false);
    odw.setUint32(16, h4, false);
    return out;
  }

  function hmacSha1(keyBytes, msgBytes) {
    let key = keyBytes instanceof Uint8Array ? keyBytes : new TextEncoder().encode(String(keyBytes));
    if (key.length > 64) key = sha1(key);
    const ipad = new Uint8Array(64);
    const opad = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
      const kb = i < key.length ? key[i] : 0;
      ipad[i] = kb ^ 0x36;
      opad[i] = kb ^ 0x5c;
    }
    const inner = new Uint8Array(64 + msgBytes.length);
    inner.set(ipad);
    inner.set(msgBytes, 64);
    const innerHash = sha1(inner);
    const outer = new Uint8Array(64 + 20);
    outer.set(opad);
    outer.set(innerHash, 64);
    return sha1(outer);
  }

  function hotp(secretBytes, counter, digits = 6) {
    const cnt = new Uint8Array(8);
    let c = BigInt(counter);
    for (let i = 7; i >= 0; i--) {
      cnt[i] = Number(c & 0xffn);
      c >>= 8n;
    }
    const mac = hmacSha1(secretBytes, cnt);
    const offset = mac[19] & 0x0f;
    const binCode =
      ((mac[offset] & 0x7f) << 24) |
      ((mac[offset + 1] & 0xff) << 16) |
      ((mac[offset + 2] & 0xff) << 8) |
      (mac[offset + 3] & 0xff);
    const mod = Math.pow(10, digits);
    return String(binCode % mod).padStart(digits, '0');
  }

  function totp(secretBytes, unixSec, stepSec = 30, digits = 6) {
    const counter = Math.floor(unixSec / stepSec);
    return hotp(secretBytes, counter, digits);
  }

  function verifyTotpWindow(secretBytes, token, unixSec, windowSteps = 1, stepSec = 30, digits = 6) {
    const base = Math.floor(unixSec / stepSec);
    for (let w = -windowSteps; w <= windowSteps; w++) {
      if (hotp(secretBytes, base + w, digits) === String(token)) {
        return { valid: true, driftSteps: w };
      }
    }
    return { valid: false, driftSteps: null };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadeTotpHotpRfc: container not found');
    el.classList.add('av-totp-lab');
    el.innerHTML = `<pre class="av-totp-output"></pre>`;
    const rfcSecret = new TextEncoder().encode('12345678901234567890');
    el.querySelector('.av-totp-output').textContent =
      `RFC 4226 HOTP(0): ${hotp(rfcSecret, 0)}\nRFC 6238 TOTP(59s, 8-digit): ${totp(rfcSecret, 59, 30, 8)}`;
    return { hotp, totp };
  }

  return { sha1, hmacSha1, hotp, totp, verifyTotpWindow, mount };
});

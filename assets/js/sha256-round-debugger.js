/**
 * Pure-JS SHA-256 & HMAC-SHA256 Compression Round State Step-Debugger
 * Implements FIPS 180-4 SHA-256 with 64-round register & W[0..63] trace,
 * RFC 4231 HMAC-SHA256 ipad/opad, and 1-bit avalanche diff inspector.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SHA256RoundDebugger = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  const H0 = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);

  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  function toUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return new Uint8Array(out);
  }

  function padMessage(bytes) {
    const bitLen = bytes.length * 8;
    const totalLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const padded = new Uint8Array(totalLen);
    padded.set(bytes, 0);
    padded[bytes.length] = 0x80;
    const view = new DataView(padded.buffer);
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    view.setUint32(totalLen - 8, hi, false);
    view.setUint32(totalLen - 4, lo, false);
    return padded;
  }

  function sha256WithTrace(input) {
    const bytes = input instanceof Uint8Array ? input : toUtf8Bytes(String(input));
    const padded = padMessage(bytes);
    const H = new Uint32Array(H0);
    const rounds = [];

    for (let offset = 0; offset < padded.length; offset += 64) {
      const W = new Uint32Array(64);
      const view = new DataView(padded.buffer, offset, 64);
      for (let t = 0; t < 16; t++) {
        W[t] = view.getUint32(t * 4, false);
      }
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
        const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
      }

      let a = H[0], b = H[1], c = H[2], d = H[3];
      let e = H[4], f = H[5], g = H[6], h = H[7];

      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;

        if (offset === padded.length - 64) {
          rounds.push({
            round: t,
            wt: W[t],
            registers: [a, b, c, d, e, f, g, h]
          });
        }
      }

      H[0] = (H[0] + a) >>> 0;
      H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0;
      H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0;
      H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0;
      H[7] = (H[7] + h) >>> 0;
    }

    let hex = '';
    const digestBytes = new Uint8Array(32);
    for (let i = 0; i < 8; i++) {
      hex += H[i].toString(16).padStart(8, '0');
      digestBytes[i * 4] = (H[i] >>> 24) & 0xff;
      digestBytes[i * 4 + 1] = (H[i] >>> 16) & 0xff;
      digestBytes[i * 4 + 2] = (H[i] >>> 8) & 0xff;
      digestBytes[i * 4 + 3] = H[i] & 0xff;
    }

    return {
      hex: hex,
      bytes: digestBytes,
      rounds: rounds
    };
  }

  function hmacSha256(keyInput, msgInput) {
    let key = keyInput instanceof Uint8Array ? keyInput : toUtf8Bytes(String(keyInput));
    const msg = msgInput instanceof Uint8Array ? msgInput : toUtf8Bytes(String(msgInput));
    if (key.length > 64) {
      key = sha256WithTrace(key).bytes;
    }
    const blockKey = new Uint8Array(64);
    blockKey.set(key, 0);

    const ipad = new Uint8Array(64 + msg.length);
    const opad = new Uint8Array(64 + 32);
    for (let i = 0; i < 64; i++) {
      ipad[i] = blockKey[i] ^ 0x36;
      opad[i] = blockKey[i] ^ 0x5c;
    }
    ipad.set(msg, 64);
    const inner = sha256WithTrace(ipad).bytes;
    opad.set(inner, 64);
    return sha256WithTrace(opad).hex;
  }

  function bitAvalancheCount(hexA, hexB) {
    let diff = 0;
    for (let i = 0; i < hexA.length; i++) {
      let x = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
      while (x > 0) {
        diff += x & 1;
        x >>= 1;
      }
    }
    return diff;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'sha-lab-shell';

    const header = document.createElement('div');
    header.className = 'sha-lab-header';
    header.innerHTML = '<h2>SHA-256 &amp; HMAC-SHA256 Round Debugger</h2><p>64-Round Compression State &amp; Bit-Avalanche Inspector</p>';

    const controls = document.createElement('div');
    controls.className = 'sha-lab-controls';
    controls.innerHTML =
      '<input type="text" value="abc" data-role="msg" aria-label="Message">' +
      '<label>Round <input type="range" min="0" max="63" value="0" data-role="round"></label>' +
      '<span class="sha-round-label" data-role="round-val">0</span>';

    const output = document.createElement('pre');
    output.className = 'sha-lab-output';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(output);
    container.appendChild(root);

    const msgEl = controls.querySelector('[data-role="msg"]');
    const roundEl = controls.querySelector('[data-role="round"]');
    const roundValEl = controls.querySelector('[data-role="round-val"]');

    function render() {
      const rIdx = parseInt(roundEl.value, 10) || 0;
      roundValEl.textContent = String(rIdx);
      const res = sha256WithTrace(msgEl.value);
      const r = res.rounds[rIdx];
      const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
      const regLines = r.registers.map(function (val, idx) {
        return names[idx] + ': 0x' + val.toString(16).padStart(8, '0');
      }).join('  ');
      output.textContent =
        'Digest: ' + res.hex + '\n' +
        'Round ' + rIdx + ' | W[' + rIdx + '] = 0x' + r.wt.toString(16).padStart(8, '0') + '\n' +
        regLines;
    }

    msgEl.addEventListener('input', render);
    roundEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    sha256WithTrace: sha256WithTrace,
    hmacSha256: hmacSha256,
    bitAvalancheCount: bitAvalancheCount,
    initUI: initUI
  };
}));

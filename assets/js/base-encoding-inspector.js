/**
 * Pure-JS Base64, Base32, Base58Check & Bech32 Checksum Inspector
 * Pure Vanilla JS + CSS3 RFC 4648 Base64/Base32, Base58, and Bech32 BCH checksums.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BaseEncodingInspector = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const B32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const B58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

  function encodeBase64(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
      const n = (b0 << 16) | (b1 << 8) | b2;
      out += B64_ALPHABET[(n >>> 18) & 63];
      out += B64_ALPHABET[(n >>> 12) & 63];
      out += i + 1 < bytes.length ? B64_ALPHABET[(n >>> 6) & 63] : '=';
      out += i + 2 < bytes.length ? B64_ALPHABET[n & 63] : '=';
    }
    return out;
  }

  function encodeBase32(bytes) {
    let out = '';
    let buffer = 0;
    let bitsLeft = 0;
    for (let i = 0; i < bytes.length; i++) {
      buffer = (buffer << 8) | bytes[i];
      bitsLeft += 8;
      while (bitsLeft >= 5) {
        out += B32_ALPHABET[(buffer >>> (bitsLeft - 5)) & 31];
        bitsLeft -= 5;
      }
    }
    if (bitsLeft > 0) {
      out += B32_ALPHABET[(buffer << (5 - bitsLeft)) & 31];
    }
    while (out.length % 8 !== 0) out += '=';
    return out;
  }

  function encodeBase58(bytes) {
    if (bytes.length === 0) return '';
    const digits = [0];
    for (let i = 0; i < bytes.length; i++) {
      let carry = bytes[i];
      for (let j = 0; j < digits.length; j++) {
        carry += digits[j] << 8;
        digits[j] = carry % 58;
        carry = (carry / 58) | 0;
      }
      while (carry > 0) {
        digits.push(carry % 58);
        carry = (carry / 58) | 0;
      }
    }
    let out = '';
    for (let i = 0; i < bytes.length && bytes[i] === 0; i++) out += '1';
    for (let j = digits.length - 1; j >= 0; j--) out += B58_ALPHABET[digits[j]];
    return out;
  }

  function bech32Polymod(values) {
    const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
    let chk = 1;
    for (let p = 0; p < values.length; p++) {
      const top = chk >>> 25;
      chk = ((chk & 0x1ffffff) << 5) ^ values[p];
      for (let i = 0; i < 5; i++) {
        if ((top >>> i) & 1) chk ^= GEN[i];
      }
    }
    return chk;
  }

  function bech32HrpExpand(hrp) {
    const ret = [];
    for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) >>> 5);
    ret.push(0);
    for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) & 31);
    return ret;
  }

  function encodeBech32(hrp, data5bit) {
    const combined = bech32HrpExpand(hrp).concat(data5bit).concat([0, 0, 0, 0, 0, 0]);
    const mod = bech32Polymod(combined) ^ 1;
    const checksum = [];
    for (let i = 0; i < 6; i++) checksum.push((mod >>> (5 * (5 - i))) & 31);
    return hrp + '1' + data5bit.concat(checksum).map(function (d) { return BECH32_CHARSET[d]; }).join('');
  }

  function verifyBech32(str) {
    const pos = str.lastIndexOf('1');
    if (pos < 1 || pos + 7 > str.length) return false;
    const hrp = str.slice(0, pos).toLowerCase();
    const data = [];
    for (let i = pos + 1; i < str.length; i++) {
      const idx = BECH32_CHARSET.indexOf(str[i].toLowerCase());
      if (idx === -1) return false;
      data.push(idx);
    }
    return bech32Polymod(bech32HrpExpand(hrp).concat(data)) === 1;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'base-lab-shell';

    const header = document.createElement('div');
    header.className = 'base-lab-header';
    header.innerHTML = '<h2>Base64, Base32, Base58 &amp; Bech32 Inspector</h2><p>RFC 4648 Bit-Packing &amp; BCH Checksum Debugger</p>';

    const input = document.createElement('input');
    input.type = 'text';
    input.value = 'foobar';
    input.className = 'base-lab-input';

    const output = document.createElement('pre');
    output.className = 'base-lab-output';

    root.appendChild(header);
    root.appendChild(input);
    root.appendChild(output);
    container.appendChild(root);

    function render() {
      const bytes = new TextEncoder().encode(input.value);
      output.textContent =
        'Base64: ' + encodeBase64(bytes) + '\n' +
        'Base32: ' + encodeBase32(bytes) + '\n' +
        'Base58: ' + encodeBase58(bytes);
    }

    input.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    encodeBase64: encodeBase64,
    encodeBase32: encodeBase32,
    encodeBase58: encodeBase58,
    encodeBech32: encodeBech32,
    verifyBech32: verifyBech32,
    initUI: initUI
  };
}));

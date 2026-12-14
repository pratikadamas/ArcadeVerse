(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGitObjectPackInspector = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function rotl(n, s) {
    return (n << s) | (n >>> (32 - s));
  }

  function sha1Hex(bytes) {
    var msg = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var len = msg.length;
    var bitLen = len * 8;
    var padLen = ((len + 8) >> 6) + 1;
    var blocks = new Uint32Array(padLen * 16);

    for (var i = 0; i < len; i++) {
      blocks[i >> 2] |= msg[i] << (24 - (i % 4) * 8);
    }
    blocks[len >> 2] |= 0x80 << (24 - (len % 4) * 8);
    blocks[blocks.length - 1] = bitLen >>> 0;
    blocks[blocks.length - 2] = Math.floor(bitLen / 0x100000000) >>> 0;

    var h0 = 0x67452301;
    var h1 = 0xefcdab89;
    var h2 = 0x98badcfe;
    var h3 = 0x10325476;
    var h4 = 0xc3d2e1f0;
    var w = new Uint32Array(80);

    for (var b = 0; b < blocks.length; b += 16) {
      for (var t = 0; t < 16; t++) w[t] = blocks[b + t];
      for (var t2 = 16; t2 < 80; t2++) {
        w[t2] = rotl(w[t2 - 3] ^ w[t2 - 8] ^ w[t2 - 14] ^ w[t2 - 16], 1);
      }
      var a = h0, b0 = h1, c = h2, d = h3, e = h4;
      for (var k = 0; k < 80; k++) {
        var f, kConst;
        if (k < 20) {
          f = (b0 & c) | ((~b0) & d);
          kConst = 0x5a827999;
        } else if (k < 40) {
          f = b0 ^ c ^ d;
          kConst = 0x6ed9eba1;
        } else if (k < 60) {
          f = (b0 & c) | (b0 & d) | (c & d);
          kConst = 0x8f1bbcdc;
        } else {
          f = b0 ^ c ^ d;
          kConst = 0xca62c1d6;
        }
        var temp = (rotl(a, 5) + f + e + kConst + w[k]) >>> 0;
        e = d;
        d = c;
        c = rotl(b0, 30) >>> 0;
        b0 = a;
        a = temp;
      }
      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b0) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
    }

    return [h0, h1, h2, h3, h4]
      .map(function (v) { return v.toString(16).padStart(8, '0'); })
      .join('');
  }

  function encodeUtf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var out = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  function decodeUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  function frameGitObject(type, payloadBytes) {
    var payload = payloadBytes instanceof Uint8Array ? payloadBytes : encodeUtf8(String(payloadBytes));
    var header = encodeUtf8(type + ' ' + payload.length + '\0');
    var framed = new Uint8Array(header.length + payload.length);
    framed.set(header, 0);
    framed.set(payload, header.length);
    return {
      framed: framed,
      sha1: sha1Hex(framed)
    };
  }

  function parseTreeEntries(treeBytes) {
    var bytes = treeBytes instanceof Uint8Array ? treeBytes : new Uint8Array(treeBytes);
    var entries = [];
    var pos = 0;

    while (pos < bytes.length) {
      var spaceIdx = bytes.indexOf(0x20, pos);
      if (spaceIdx === -1) break;
      var mode = decodeUtf8(bytes.subarray(pos, spaceIdx));
      var nulIdx = bytes.indexOf(0x00, spaceIdx + 1);
      if (nulIdx === -1 || nulIdx + 21 > bytes.length) break;
      var path = decodeUtf8(bytes.subarray(spaceIdx + 1, nulIdx));
      var hashHex = '';
      for (var i = 0; i < 20; i++) {
        hashHex += bytes[nulIdx + 1 + i].toString(16).padStart(2, '0');
      }
      entries.push({ mode: mode, path: path, sha1: hashHex });
      pos = nulIdx + 21;
    }
    return entries;
  }

  function decodeDeltaVarint(bytes, startPos) {
    var pos = startPos;
    var val = 0;
    var shift = 0;
    while (pos < bytes.length) {
      var b = bytes[pos++];
      val |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    return { value: val >>> 0, nextPos: pos };
  }

  function applyOfsDelta(baseBytes, deltaBytes) {
    var base = baseBytes instanceof Uint8Array ? baseBytes : new Uint8Array(baseBytes);
    var delta = deltaBytes instanceof Uint8Array ? deltaBytes : new Uint8Array(deltaBytes);

    var baseInfo = decodeDeltaVarint(delta, 0);
    var targetInfo = decodeDeltaVarint(delta, baseInfo.nextPos);
    var pos = targetInfo.nextPos;

    var out = new Uint8Array(targetInfo.value);
    var outPos = 0;
    var opcodes = [];

    while (pos < delta.length) {
      var cmd = delta[pos++];
      if (cmd & 0x80) {
        var cpOff = 0;
        var cpSize = 0;
        if (cmd & 0x01) cpOff |= delta[pos++];
        if (cmd & 0x02) cpOff |= delta[pos++] << 8;
        if (cmd & 0x04) cpOff |= delta[pos++] << 16;
        if (cmd & 0x08) cpOff |= delta[pos++] << 24;
        if (cmd & 0x10) cpSize |= delta[pos++];
        if (cmd & 0x20) cpSize |= delta[pos++] << 8;
        if (cmd & 0x40) cpSize |= delta[pos++] << 16;
        if (cpSize === 0) cpSize = 0x10000;

        out.set(base.subarray(cpOff, cpOff + cpSize), outPos);
        outPos += cpSize;
        opcodes.push({ op: 'COPY', offset: cpOff, size: cpSize });
      } else if (cmd > 0) {
        out.set(delta.subarray(pos, pos + cmd), outPos);
        outPos += cmd;
        pos += cmd;
        opcodes.push({ op: 'INSERT', size: cmd });
      } else {
        throw new Error('Reserved delta opcode 0x00');
      }
    }

    return {
      baseSize: baseInfo.value,
      targetSize: targetInfo.value,
      bytes: out,
      opcodes: opcodes
    };
  }

  var modalEl = null;

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'gpi-modal is-open';
    modalEl.innerHTML =
      '<div class="gpi-dialog" role="dialog" aria-modal="true" aria-label="Git Object and Packfile Inspector">' +
      '  <div class="gpi-header">' +
      '    <h2>Git Loose Object &amp; Packfile OFS_DELTA Inspector</h2>' +
      '    <button type="button" class="gpi-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="gpi-controls">' +
      '    <label>Object Type: <select id="gpi-type"><option value="blob">blob</option><option value="commit">commit</option></select></label>' +
      '    <label>Payload: <textarea id="gpi-payload" rows="4">hello world\n</textarea></label>' +
      '  </div>' +
      '  <div class="gpi-result">' +
      '    <div id="gpi-sha1" class="gpi-sha1"></div>' +
      '    <pre id="gpi-hex"></pre>' +
      '  </div>' +
      '</div>';

    document.body.appendChild(modalEl);

    var typeEl = modalEl.querySelector('#gpi-type');
    var payloadEl = modalEl.querySelector('#gpi-payload');
    var shaEl = modalEl.querySelector('#gpi-sha1');
    var hexEl = modalEl.querySelector('#gpi-hex');

    function update() {
      var res = frameGitObject(typeEl.value, payloadEl.value);
      shaEl.textContent = 'SHA-1: ' + res.sha1 + ' (' + res.framed.length + ' bytes framed)';
      var hex = Array.from(res.framed.slice(0, 64))
        .map(function (b) { return b.toString(16).padStart(2, '0'); })
        .join(' ');
      hexEl.textContent = hex + (res.framed.length > 64 ? ' ...' : '');
    }

    typeEl.addEventListener('change', update);
    payloadEl.addEventListener('input', update);
    modalEl.querySelector('.gpi-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    sha1Hex: sha1Hex,
    frameGitObject: frameGitObject,
    parseTreeEntries: parseTreeEntries,
    decodeDeltaVarint: decodeDeltaVarint,
    applyOfsDelta: applyOfsDelta,
    openModal: openModal,
    closeModal: closeModal
  };
});

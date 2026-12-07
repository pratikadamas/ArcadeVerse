/**
 * ArcadeVerse - Pure-JS DNS Wire-Format Packet Builder & Label-Compression Pointer Decoder
 * Architectural Implementation for Issue #2340
 *
 * - Full RFC 1035 binary packet builder & parser supporting A, AAAA, MX, TXT, and CNAME records.
 * - Length-prefixed QNAME encoding and 0xC0 pointer decompression with cycle/loop protection.
 * - Annotated byte-span mapping for interactive hex-to-field highlighting.
 * - 100% Pure Vanilla JS; zero external libraries, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDnsWireInspector = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RECORD_TYPES = {
    A: 1,
    CNAME: 5,
    MX: 15,
    TXT: 16,
    AAAA: 28
  };

  var TYPE_NAMES = {
    1: 'A',
    5: 'CNAME',
    15: 'MX',
    16: 'TXT',
    28: 'AAAA'
  };

  function encodeQName(domain) {
    var clean = String(domain || '').trim().replace(/\.+$/, '');
    if (!clean) return [0];
    var labels = clean.split('.');
    var bytes = [];
    for (var i = 0; i < labels.length; i++) {
      var lbl = labels[i];
      if (lbl.length === 0 || lbl.length > 63) {
        throw new Error('Invalid DNS label length: "' + lbl + '"');
      }
      bytes.push(lbl.length);
      for (var c = 0; c < lbl.length; c++) {
        bytes.push(lbl.charCodeAt(c) & 0x7f);
      }
    }
    bytes.push(0);
    if (bytes.length > 255) {
      throw new Error('Encoded QNAME exceeds 255 bytes');
    }
    return bytes;
  }

  /**
   * Decodes a DNS domain name starting at `offset`, resolving 0xC0 compression pointers
   * with strict visited-offset cycle detection and jump-limit protection.
   */
  function decodeName(bytes, offset, maxJumps) {
    var limit = maxJumps || 16;
    var pos = offset;
    var nextOffset = null;
    var labels = [];
    var visited = {};
    var pointersUsed = [];
    var jumps = 0;

    while (pos < bytes.length) {
      var len = bytes[pos];

      if (len === 0) {
        if (nextOffset === null) nextOffset = pos + 1;
        break;
      }

      // 0xC0 compression pointer (top 2 bits = 11)
      if ((len & 0xc0) === 0xc0) {
        if (pos + 1 >= bytes.length) {
          throw new Error('Truncated DNS compression pointer at offset ' + pos);
        }
        var ptr = ((len & 0x3f) << 8) | bytes[pos + 1];
        if (ptr >= bytes.length) {
          throw new Error('DNS compression pointer out of bounds: ' + ptr);
        }
        if (visited[ptr]) {
          throw new Error('DNS pointer loop detected at offset ' + ptr);
        }
        visited[pos] = true;
        pointersUsed.push({ at: pos, target: ptr });
        if (nextOffset === null) nextOffset = pos + 2;
        pos = ptr;
        jumps++;
        if (jumps > limit) {
          throw new Error('DNS pointer jump limit exceeded');
        }
        continue;
      }

      if ((len & 0xc0) !== 0) {
        throw new Error('Invalid DNS label length bits at offset ' + pos);
      }

      if (visited[pos]) {
        throw new Error('DNS label cycle detected at offset ' + pos);
      }
      visited[pos] = true;

      if (pos + 1 + len > bytes.length) {
        throw new Error('Truncated DNS label at offset ' + pos);
      }

      var label = '';
      for (var i = 0; i < len; i++) {
        label += String.fromCharCode(bytes[pos + 1 + i]);
      }
      labels.push(label);
      pos += 1 + len;
    }

    if (nextOffset === null) nextOffset = pos;

    return {
      name: labels.join('.') || '.',
      nextOffset: nextOffset,
      pointersUsed: pointersUsed
    };
  }

  function parseIPv4(ip) {
    var parts = String(ip || '93.184.216.34').trim().split('.');
    if (parts.length !== 4) return [93, 184, 216, 34];
    return parts.map(function (p) {
      var n = parseInt(p, 10);
      return Number.isFinite(n) ? Math.max(0, Math.min(255, n)) : 0;
    });
  }

  function parseIPv6(ip) {
    var src = String(ip || '2001:db8::1').trim();
    var halves = src.split('::');
    var left = halves[0] ? halves[0].split(':') : [];
    var right = halves.length > 1 && halves[1] ? halves[1].split(':') : [];
    var missing = Math.max(0, 8 - (left.length + right.length));
    var groups = left.slice();
    for (var m = 0; m < missing; m++) groups.push('0');
    groups = groups.concat(right);
    while (groups.length < 8) groups.push('0');

    var bytes = [];
    for (var i = 0; i < 8; i++) {
      var val = parseInt(groups[i] || '0', 16) || 0;
      bytes.push((val >> 8) & 0xff, val & 0xff);
    }
    return bytes;
  }

  function formatIPv6(bytes, offset) {
    var groups = [];
    for (var i = 0; i < 16; i += 2) {
      var val = (bytes[offset + i] << 8) | bytes[offset + i + 1];
      groups.push(val.toString(16));
    }
    return groups.join(':');
  }

  function pushUint16(arr, val) {
    arr.push((val >> 8) & 0xff, val & 0xff);
  }

  function pushUint32(arr, val) {
    arr.push((val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff);
  }

  function encodeRData(typeName, value) {
    if (typeName === 'A') {
      return parseIPv4(value);
    }
    if (typeName === 'AAAA') {
      return parseIPv6(value);
    }
    if (typeName === 'CNAME') {
      return encodeQName(value || 'edge.example.com');
    }
    if (typeName === 'MX') {
      var out = [];
      pushUint16(out, 10);
      return out.concat(encodeQName(value || 'mail.example.com'));
    }
    // TXT
    var text = String(value || 'v=spf1 -all');
    var len = Math.min(255, text.length);
    var txtBytes = [len];
    for (var i = 0; i < len; i++) {
      txtBytes.push(text.charCodeAt(i) & 0xff);
    }
    return txtBytes;
  }

  /**
   * Builds an RFC 1035 DNS packet (Uint8Array) with optional Answer RR & 0xC0 compression.
   */
  function buildDnsPacket(options) {
    var opts = options || {};
    var id = opts.id !== undefined ? opts.id & 0xffff : 0x1a2b;
    var isResponse = opts.isResponse !== false;
    var rd = opts.rd !== false ? 1 : 0;
    var ra = isResponse && opts.ra !== false ? 1 : 0;
    var flags = ((isResponse ? 1 : 0) << 15) | (rd << 8) | (ra << 7);

    var domain = opts.domain || 'arcade.example.com';
    var qtypeName = RECORD_TYPES[opts.qtype] ? opts.qtype : 'A';
    var qtype = RECORD_TYPES[qtypeName];
    var anCount = isResponse ? 1 : 0;

    var bytes = [];
    // 12-byte Header
    pushUint16(bytes, id);
    pushUint16(bytes, flags);
    pushUint16(bytes, 1); // QDCOUNT
    pushUint16(bytes, anCount);
    pushUint16(bytes, 0); // NSCOUNT
    pushUint16(bytes, 0); // ARCOUNT

    // Question
    var qnameStart = bytes.length; // 12
    var qnameBytes = encodeQName(domain);
    bytes = bytes.concat(qnameBytes);
    pushUint16(bytes, qtype);
    pushUint16(bytes, 1); // QCLASS IN

    // Answer
    if (anCount > 0) {
      if (opts.compress !== false) {
        bytes.push(0xc0, qnameStart & 0xff); // 0xC00C pointer to Question QNAME
      } else {
        bytes = bytes.concat(qnameBytes);
      }
      pushUint16(bytes, qtype);
      pushUint16(bytes, 1); // CLASS IN
      pushUint32(bytes, opts.ttl !== undefined ? opts.ttl : 300);
      var rdata = encodeRData(qtypeName, opts.rdata);
      pushUint16(bytes, rdata.length);
      bytes = bytes.concat(rdata);
    }

    return new Uint8Array(bytes);
  }

  function hexToBytes(hexStr) {
    var clean = String(hexStr || '').replace(/[^0-9a-fA-F]/g, '');
    if (clean.length % 2 !== 0) {
      throw new Error('Hex string must have an even number of nibbles');
    }
    var out = new Uint8Array(clean.length / 2);
    for (var i = 0; i < out.length; i++) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function bytesToHex(bytes) {
    var parts = [];
    for (var i = 0; i < bytes.length; i++) {
      var h = bytes[i].toString(16).toUpperCase();
      parts.push(h.length === 1 ? '0' + h : h);
    }
    return parts.join(' ');
  }

  function readUint16(bytes, offset) {
    return (bytes[offset] << 8) | bytes[offset + 1];
  }

  function readUint32(bytes, offset) {
    return (
      ((bytes[offset] << 24) |
        (bytes[offset + 1] << 16) |
        (bytes[offset + 2] << 8) |
        bytes[offset + 3]) >>>
      0
    );
  }

  /**
   * Parses a binary DNS packet (Uint8Array or hex string) and generates byte-range spans.
   */
  function parseDnsPacket(input) {
    var bytes = typeof input === 'string' ? hexToBytes(input) : new Uint8Array(input);
    if (bytes.length < 12) {
      throw new Error('DNS packet must be at least 12 bytes');
    }

    var id = readUint16(bytes, 0);
    var flagsVal = readUint16(bytes, 2);
    var qdcount = readUint16(bytes, 4);
    var ancount = readUint16(bytes, 6);
    var nscount = readUint16(bytes, 8);
    var arcount = readUint16(bytes, 10);

    var header = {
      id: id,
      flagsRaw: flagsVal,
      qr: (flagsVal >> 15) & 1,
      opcode: (flagsVal >> 11) & 0x0f,
      aa: (flagsVal >> 10) & 1,
      tc: (flagsVal >> 9) & 1,
      rd: (flagsVal >> 8) & 1,
      ra: (flagsVal >> 7) & 1,
      rcode: flagsVal & 0x0f,
      qdcount: qdcount,
      ancount: ancount,
      nscount: nscount,
      arcount: arcount
    };

    var spans = [
      { start: 0, end: 1, kind: 'header', label: 'Transaction ID: 0x' + id.toString(16).toUpperCase() },
      { start: 2, end: 3, kind: 'flags', label: 'Flags: 0x' + flagsVal.toString(16).toUpperCase() },
      { start: 4, end: 11, kind: 'header', label: 'Section Counts (QD=' + qdcount + ', AN=' + ancount + ')' }
    ];

    var offset = 12;
    var questions = [];
    for (var q = 0; q < qdcount; q++) {
      var qStart = offset;
      var decodedQ = decodeName(bytes, offset);
      offset = decodedQ.nextOffset;
      if (offset + 4 > bytes.length) throw new Error('Truncated DNS question');
      var qtype = readUint16(bytes, offset);
      var qclass = readUint16(bytes, offset + 2);
      offset += 4;
      questions.push({
        name: decodedQ.name,
        type: qtype,
        typeName: TYPE_NAMES[qtype] || String(qtype),
        class: qclass
      });
      spans.push({
        start: qStart,
        end: offset - 1,
        kind: 'question',
        label: 'Question: ' + decodedQ.name + ' (' + (TYPE_NAMES[qtype] || qtype) + ')'
      });
    }

    var answers = [];
    for (var a = 0; a < ancount; a++) {
      var aStart = offset;
      var decodedA = decodeName(bytes, offset);
      offset = decodedA.nextOffset;
      if (offset + 10 > bytes.length) throw new Error('Truncated DNS answer header');

      for (var p = 0; p < decodedA.pointersUsed.length; p++) {
        var ptrInfo = decodedA.pointersUsed[p];
        spans.push({
          start: ptrInfo.at,
          end: ptrInfo.at + 1,
          kind: 'pointer',
          label: '0xC0 Compression Pointer -> offset ' + ptrInfo.target + ' (' + decodedA.name + ')'
        });
      }

      var atype = readUint16(bytes, offset);
      var aclass = readUint16(bytes, offset + 2);
      var ttl = readUint32(bytes, offset + 4);
      var rdlen = readUint16(bytes, offset + 8);
      offset += 10;
      if (offset + rdlen > bytes.length) throw new Error('Truncated DNS RDATA');

      var rdataStart = offset;
      var rdataDecoded = '';
      var tName = TYPE_NAMES[atype] || String(atype);

      if (atype === RECORD_TYPES.A && rdlen === 4) {
        rdataDecoded =
          bytes[offset] + '.' + bytes[offset + 1] + '.' + bytes[offset + 2] + '.' + bytes[offset + 3];
      } else if (atype === RECORD_TYPES.AAAA && rdlen === 16) {
        rdataDecoded = formatIPv6(bytes, offset);
      } else if (atype === RECORD_TYPES.CNAME) {
        rdataDecoded = decodeName(bytes, offset).name;
      } else if (atype === RECORD_TYPES.MX && rdlen >= 3) {
        var pref = readUint16(bytes, offset);
        rdataDecoded = pref + ' ' + decodeName(bytes, offset + 2).name;
      } else if (atype === RECORD_TYPES.TXT && rdlen >= 1) {
        var txtLen = bytes[offset];
        var chars = [];
        for (var ti = 0; ti < txtLen && offset + 1 + ti < bytes.length; ti++) {
          chars.push(String.fromCharCode(bytes[offset + 1 + ti]));
        }
        rdataDecoded = chars.join('');
      } else {
        rdataDecoded = bytesToHex(bytes.slice(offset, offset + rdlen));
      }

      offset += rdlen;
      answers.push({
        name: decodedA.name,
        type: atype,
        typeName: tName,
        class: aclass,
        ttl: ttl,
        rdlength: rdlen,
        rdata: rdataDecoded,
        pointersUsed: decodedA.pointersUsed
      });

      spans.push({
        start: aStart,
        end: rdataStart - 1,
        kind: 'answer',
        label: 'Answer RR: ' + decodedA.name + ' ' + tName + ' TTL=' + ttl
      });
      spans.push({
        start: rdataStart,
        end: offset - 1,
        kind: 'rdata',
        label: 'RDATA (' + tName + '): ' + rdataDecoded
      });
    }

    return {
      bytes: bytes,
      hex: bytesToHex(bytes),
      header: header,
      questions: questions,
      answers: answers,
      spans: spans
    };
  }

  // =========================================================================
  // Interactive DNS Wire Inspector Modal UI
  // =========================================================================

  var modalEl = null;

  var SAMPLE_DEFAULTS = {
    A: '93.184.216.34',
    AAAA: '2606:2800:220:1:248:1893:25c8:1946',
    MX: 'mail.example.com',
    TXT: 'v=spf1 include:_spf.example.com ~all',
    CNAME: 'cdn.example.net'
  };

  function spanForByte(spans, byteIdx) {
    // Prefer specific pointer/rdata spans over broader answer spans
    var priority = { pointer: 4, rdata: 3, flags: 2, question: 2, answer: 1, header: 1 };
    var best = null;
    for (var i = 0; i < spans.length; i++) {
      var s = spans[i];
      if (byteIdx >= s.start && byteIdx <= s.end) {
        if (!best || (priority[s.kind] || 0) > (priority[best.kind] || 0)) {
          best = s;
        }
      }
    }
    return best;
  }

  function renderParsedPacket(parsed) {
    if (!modalEl) return;
    var hexGrid = modalEl.querySelector('#dwi-hex-grid');
    var treeEl = modalEl.querySelector('#dwi-decoded-tree');
    var hoverEl = modalEl.querySelector('#dwi-hover-info');
    var errEl = modalEl.querySelector('#dwi-error-msg');
    if (errEl) errEl.textContent = '';

    if (hexGrid) {
      hexGrid.innerHTML = '';
      for (var i = 0; i < parsed.bytes.length; i++) {
        (function (idx) {
          var b = parsed.bytes[idx];
          var span = spanForByte(parsed.spans, idx);
          var cell = document.createElement('span');
          cell.className = 'dwi-byte' + (span ? ' dwi-kind-' + span.kind : '');
          var h = b.toString(16).toUpperCase();
          cell.textContent = h.length === 1 ? '0' + h : h;
          cell.title = span ? span.label : 'Offset ' + idx;
          cell.addEventListener('mouseenter', function () {
            if (hoverEl) {
              hoverEl.textContent =
                'Offset 0x' + idx.toString(16).toUpperCase() + ': ' + (span ? span.label : 'Raw byte');
            }
          });
          hexGrid.appendChild(cell);
        })(i);
      }
    }

    if (treeEl) {
      var h = parsed.header;
      var html =
        '<div class="dwi-sec"><strong>Header</strong>: ID=0x' +
        h.id.toString(16).toUpperCase() +
        ' QR=' + h.qr + ' RD=' + h.rd + ' RA=' + h.ra + ' QD=' + h.qdcount + ' AN=' + h.ancount +
        '</div>';
      parsed.questions.forEach(function (q, qi) {
        html +=
          '<div class="dwi-sec"><strong>Question ' + (qi + 1) + '</strong>: ' +
          q.name + ' [' + q.typeName + ']</div>';
      });
      parsed.answers.forEach(function (a, ai) {
        html +=
          '<div class="dwi-sec"><strong>Answer ' + (ai + 1) + '</strong>: ' +
          a.name + ' [' + a.typeName + '] TTL=' + a.ttl + ' -> <code>' + a.rdata + '</code>' +
          (a.pointersUsed.length ? ' (0xC0 pointer)' : '') +
          '</div>';
      });
      treeEl.innerHTML = html;
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;
    var overlay = document.createElement('div');
    overlay.id = 'dwi-modal';
    overlay.className = 'dwi-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'DNS Wire-Format Packet Builder and Pointer Decoder');

    overlay.innerHTML =
      '<div class="dwi-dialog">' +
        '<header class="dwi-header">' +
          '<div>' +
            '<h2>RFC 1035 DNS Wire-Format Packet Inspector</h2>' +
            '<p class="dwi-subtitle">12-byte header, QNAME length-prefixed labels & 0xC0 compression pointer decoder</p>' +
          '</div>' +
          '<button type="button" class="dwi-close-btn" id="dwi-close-btn">Close</button>' +
        '</header>' +
        '<div class="dwi-body">' +
          '<div class="dwi-builder">' +
            '<div class="dwi-group"><label class="dwi-label">Domain</label><input id="dwi-domain" type="text" class="dwi-input" value="arcade.example.com"></div>' +
            '<div class="dwi-group"><label class="dwi-label">Type</label><select id="dwi-type" class="dwi-select"><option value="A">A</option><option value="AAAA">AAAA</option><option value="CNAME">CNAME</option><option value="MX">MX</option><option value="TXT">TXT</option></select></div>' +
            '<div class="dwi-group"><label class="dwi-label">Answer RDATA</label><input id="dwi-rdata" type="text" class="dwi-input" value="93.184.216.34"></div>' +
            '<label class="dwi-check"><input id="dwi-compress" type="checkbox" checked> Use 0xC0 Pointer</label>' +
            '<button type="button" class="dwi-btn dwi-btn-accent" id="dwi-build-btn">Build Packet</button>' +
          '</div>' +
          '<div class="dwi-hex-input-row">' +
            '<input id="dwi-hex-input" type="text" class="dwi-input dwi-mono" placeholder="Paste raw DNS hex bytes..." aria-label="Raw DNS hex">' +
            '<button type="button" class="dwi-btn" id="dwi-parse-btn">Decode Hex</button>' +
          '</div>' +
          '<div class="dwi-error" id="dwi-error-msg"></div>' +
          '<div class="dwi-hover-bar" id="dwi-hover-info">Hover any hex byte to inspect RFC 1035 field</div>' +
          '<div class="dwi-hex-grid" id="dwi-hex-grid"></div>' +
          '<div class="dwi-decoded-tree" id="dwi-decoded-tree"></div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    overlay.querySelector('#dwi-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    var typeSel = overlay.querySelector('#dwi-type');
    var rdataInp = overlay.querySelector('#dwi-rdata');
    typeSel.addEventListener('change', function () {
      rdataInp.value = SAMPLE_DEFAULTS[this.value] || '';
    });

    function rebuild() {
      try {
        var pkt = buildDnsPacket({
          domain: overlay.querySelector('#dwi-domain').value,
          qtype: typeSel.value,
          rdata: rdataInp.value,
          compress: overlay.querySelector('#dwi-compress').checked,
          isResponse: true
        });
        var parsed = parseDnsPacket(pkt);
        overlay.querySelector('#dwi-hex-input').value = parsed.hex;
        renderParsedPacket(parsed);
      } catch (err) {
        overlay.querySelector('#dwi-error-msg').textContent = err.message;
      }
    }

    overlay.querySelector('#dwi-build-btn').addEventListener('click', rebuild);
    overlay.querySelector('#dwi-parse-btn').addEventListener('click', function () {
      try {
        var parsed = parseDnsPacket(overlay.querySelector('#dwi-hex-input').value);
        renderParsedPacket(parsed);
      } catch (err) {
        overlay.querySelector('#dwi-error-msg').textContent = err.message;
      }
    });

    rebuild();
  }

  function openModal() {
    var overlay = buildModalDOM();
    overlay.classList.add('is-open');
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    RECORD_TYPES: RECORD_TYPES,
    TYPE_NAMES: TYPE_NAMES,
    encodeQName: encodeQName,
    decodeName: decodeName,
    buildDnsPacket: buildDnsPacket,
    parseDnsPacket: parseDnsPacket,
    hexToBytes: hexToBytes,
    bytesToHex: bytesToHex,
    openModal: openModal,
    closeModal: closeModal
  };
});

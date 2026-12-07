/**
 * ArcadeVerse - Deterministic MessagePack & CBOR (RFC 8949) Binary Tag/Type Stream Inspector
 * Architectural Implementation for Issue #2338
 *
 * - Pure-JS MessagePack & CBOR (RFC 8949) encoder/decoder supporting ints, floats (IEEE 754),
 *   booleans, null, UTF-8 strings, arrays, and nested maps with deterministic key ordering.
 * - Color-coded byte-level major-type/tag annotations and JSON size-savings meter.
 * - 100% Pure Vanilla JS; zero external libraries, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMsgPackCborInspector = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function utf8Encode(str) {
    if (typeof TextEncoder === 'function') {
      return Array.from(new TextEncoder().encode(str));
    }
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        var lo = str.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (lo - 0xdc00);
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function utf8Decode(bytes) {
    if (typeof TextDecoder === 'function') {
      return new TextDecoder().decode(new Uint8Array(bytes));
    }
    var out = '';
    for (var i = 0; i < bytes.length; ) {
      var b0 = bytes[i++];
      if (b0 < 0x80) {
        out += String.fromCharCode(b0);
      } else if (b0 < 0xe0) {
        out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i++] & 0x3f));
      } else if (b0 < 0xf0) {
        out += String.fromCharCode(
          ((b0 & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f)
        );
      } else {
        var cp =
          ((b0 & 0x07) << 18) |
          ((bytes[i++] & 0x3f) << 12) |
          ((bytes[i++] & 0x3f) << 6) |
          (bytes[i++] & 0x3f);
        cp -= 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      }
    }
    return out;
  }

  function float64ToBytes(num) {
    var buf = new ArrayBuffer(8);
    new DataView(buf).setFloat64(0, num, false);
    return Array.from(new Uint8Array(buf));
  }

  function bytesToFloat64(bytes, offset) {
    var buf = new ArrayBuffer(8);
    var view = new Uint8Array(buf);
    for (var i = 0; i < 8; i++) view[i] = bytes[offset + i];
    return new DataView(buf).getFloat64(0, false);
  }

  function pushU16(arr, v) {
    arr.push((v >> 8) & 0xff, v & 0xff);
  }

  function pushU32(arr, v) {
    arr.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
  }

  // =========================================================================
  // MessagePack Encoder & Decoder
  // =========================================================================

  function inspectMsgPack(value) {
    var bytes = [];
    var spans = [];

    function write(val) {
      var start = bytes.length;
      if (val === null || val === undefined) {
        bytes.push(0xc0);
        spans.push({ start: start, end: start, kind: 'prim', label: 'nil (0xC0)' });
        return;
      }
      if (typeof val === 'boolean') {
        bytes.push(val ? 0xc3 : 0xc2);
        spans.push({ start: start, end: start, kind: 'prim', label: 'bool: ' + val });
        return;
      }
      if (typeof val === 'number') {
        if (Number.isInteger(val) && val >= -2147483648 && val <= 4294967295) {
          if (val >= 0 && val <= 0x7f) {
            bytes.push(val);
            spans.push({ start: start, end: start, kind: 'int', label: 'pos fixint: ' + val });
          } else if (val >= -32 && val < 0) {
            bytes.push(val & 0xff);
            spans.push({ start: start, end: start, kind: 'int', label: 'neg fixint: ' + val });
          } else if (val >= 0 && val <= 0xff) {
            bytes.push(0xcc, val);
            spans.push({ start: start, end: start + 1, kind: 'int', label: 'uint8: ' + val });
          } else if (val >= 0 && val <= 0xffff) {
            bytes.push(0xcd);
            pushU16(bytes, val);
            spans.push({ start: start, end: bytes.length - 1, kind: 'int', label: 'uint16: ' + val });
          } else if (val >= 0) {
            bytes.push(0xce);
            pushU32(bytes, val);
            spans.push({ start: start, end: bytes.length - 1, kind: 'int', label: 'uint32: ' + val });
          } else if (val >= -128) {
            bytes.push(0xd0, val & 0xff);
            spans.push({ start: start, end: start + 1, kind: 'int', label: 'int8: ' + val });
          } else if (val >= -32768) {
            bytes.push(0xd1);
            pushU16(bytes, val & 0xffff);
            spans.push({ start: start, end: bytes.length - 1, kind: 'int', label: 'int16: ' + val });
          } else {
            bytes.push(0xd2);
            pushU32(bytes, val | 0);
            spans.push({ start: start, end: bytes.length - 1, kind: 'int', label: 'int32: ' + val });
          }
          return;
        }
        bytes.push(0xcb);
        bytes = bytes.concat(float64ToBytes(val));
        spans.push({ start: start, end: bytes.length - 1, kind: 'float', label: 'float64: ' + val });
        return;
      }
      if (typeof val === 'string') {
        var utf8 = utf8Encode(val);
        if (utf8.length <= 31) {
          bytes.push(0xa0 | utf8.length);
        } else if (utf8.length <= 0xff) {
          bytes.push(0xd9, utf8.length);
        } else {
          bytes.push(0xda);
          pushU16(bytes, utf8.length);
        }
        spans.push({ start: start, end: bytes.length - 1, kind: 'tag', label: 'str tag (len=' + utf8.length + ')' });
        var pStart = bytes.length;
        for (var i = 0; i < utf8.length; i++) bytes.push(utf8[i]);
        if (utf8.length > 0) {
          spans.push({ start: pStart, end: bytes.length - 1, kind: 'str', label: 'str: "' + val + '"' });
        }
        return;
      }
      if (Array.isArray(val)) {
        if (val.length <= 15) {
          bytes.push(0x90 | val.length);
        } else {
          bytes.push(0xdc);
          pushU16(bytes, val.length);
        }
        spans.push({ start: start, end: bytes.length - 1, kind: 'container', label: 'array (' + val.length + ' items)' });
        for (var a = 0; a < val.length; a++) write(val[a]);
        return;
      }
      var keys = Object.keys(val).sort();
      if (keys.length <= 15) {
        bytes.push(0x80 | keys.length);
      } else {
        bytes.push(0xde);
        pushU16(bytes, keys.length);
      }
      spans.push({ start: start, end: bytes.length - 1, kind: 'container', label: 'map (' + keys.length + ' pairs)' });
      for (var k = 0; k < keys.length; k++) {
        write(keys[k]);
        write(val[keys[k]]);
      }
    }

    write(value);
    return { bytes: new Uint8Array(bytes), spans: spans };
  }

  function encodeMsgPack(value) {
    return inspectMsgPack(value).bytes;
  }

  function decodeMsgPack(input) {
    var bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    var pos = 0;

    function read() {
      var b = bytes[pos++];
      if (b <= 0x7f) return b;
      if (b >= 0xe0) return b - 256;
      if (b >= 0xa0 && b <= 0xbf) {
        var slen = b & 0x1f;
        var s = utf8Decode(bytes.slice(pos, pos + slen));
        pos += slen;
        return s;
      }
      if (b >= 0x90 && b <= 0x9f) {
        var alen = b & 0x0f;
        var arr = [];
        for (var i = 0; i < alen; i++) arr.push(read());
        return arr;
      }
      if (b >= 0x80 && b <= 0x8f) {
        var mlen = b & 0x0f;
        var obj = {};
        for (var m = 0; m < mlen; m++) {
          var key = read();
          obj[key] = read();
        }
        return obj;
      }
      switch (b) {
        case 0xc0: return null;
        case 0xc2: return false;
        case 0xc3: return true;
        case 0xcb: {
          var f = bytesToFloat64(bytes, pos);
          pos += 8;
          return f;
        }
        case 0xcc: return bytes[pos++];
        case 0xcd: {
          var u16 = (bytes[pos] << 8) | bytes[pos + 1];
          pos += 2;
          return u16;
        }
        case 0xce: {
          var u32 = ((bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]) >>> 0;
          pos += 4;
          return u32;
        }
        case 0xd0: {
          var i8 = bytes[pos++];
          return i8 > 127 ? i8 - 256 : i8;
        }
        case 0xd1: {
          var i16 = (bytes[pos] << 8) | bytes[pos + 1];
          pos += 2;
          return i16 > 32767 ? i16 - 65536 : i16;
        }
        case 0xd2: {
          var i32 = (bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
          pos += 4;
          return i32;
        }
        case 0xd9: {
          var l8 = bytes[pos++];
          var s8 = utf8Decode(bytes.slice(pos, pos + l8));
          pos += l8;
          return s8;
        }
        case 0xda: {
          var l16 = (bytes[pos] << 8) | bytes[pos + 1];
          pos += 2;
          var s16 = utf8Decode(bytes.slice(pos, pos + l16));
          pos += l16;
          return s16;
        }
        case 0xdc: {
          var arr16 = (bytes[pos] << 8) | bytes[pos + 1];
          pos += 2;
          var aOut = [];
          for (var ai = 0; ai < arr16; ai++) aOut.push(read());
          return aOut;
        }
        case 0xde: {
          var map16 = (bytes[pos] << 8) | bytes[pos + 1];
          pos += 2;
          var mOut = {};
          for (var mi = 0; mi < map16; mi++) {
            var mk = read();
            mOut[mk] = read();
          }
          return mOut;
        }
        default:
          throw new Error('Unsupported MessagePack tag 0x' + b.toString(16));
      }
    }

    return read();
  }

  // =========================================================================
  // CBOR (RFC 8949) Encoder & Decoder
  // =========================================================================

  function inspectCbor(value) {
    var bytes = [];
    var spans = [];

    function pushHeader(major, arg, kind, label) {
      var start = bytes.length;
      var mt = (major & 7) << 5;
      if (arg < 24) {
        bytes.push(mt | arg);
      } else if (arg <= 0xff) {
        bytes.push(mt | 24, arg);
      } else if (arg <= 0xffff) {
        bytes.push(mt | 25);
        pushU16(bytes, arg);
      } else {
        bytes.push(mt | 26);
        pushU32(bytes, arg);
      }
      spans.push({ start: start, end: bytes.length - 1, kind: kind, label: label });
    }

    function write(val) {
      var start = bytes.length;
      if (val === null || val === undefined) {
        bytes.push(0xf6);
        spans.push({ start: start, end: start, kind: 'prim', label: 'Major 7: null (0xF6)' });
        return;
      }
      if (typeof val === 'boolean') {
        bytes.push(val ? 0xf5 : 0xf4);
        spans.push({ start: start, end: start, kind: 'prim', label: 'Major 7: ' + val });
        return;
      }
      if (typeof val === 'number') {
        if (Number.isInteger(val) && val >= -4294967296 && val <= 4294967295) {
          if (val >= 0) {
            pushHeader(0, val, 'int', 'Major 0 uint: ' + val);
          } else {
            pushHeader(1, -1 - val, 'int', 'Major 1 nint: ' + val);
          }
          return;
        }
        bytes.push(0xfb);
        bytes = bytes.concat(float64ToBytes(val));
        spans.push({ start: start, end: bytes.length - 1, kind: 'float', label: 'Major 7 float64: ' + val });
        return;
      }
      if (typeof val === 'string') {
        var utf8 = utf8Encode(val);
        pushHeader(3, utf8.length, 'tag', 'Major 3 text len=' + utf8.length);
        var pStart = bytes.length;
        for (var i = 0; i < utf8.length; i++) bytes.push(utf8[i]);
        if (utf8.length > 0) {
          spans.push({ start: pStart, end: bytes.length - 1, kind: 'str', label: 'UTF-8: "' + val + '"' });
        }
        return;
      }
      if (Array.isArray(val)) {
        pushHeader(4, val.length, 'container', 'Major 4 array (' + val.length + ')');
        for (var a = 0; a < val.length; a++) write(val[a]);
        return;
      }
      var keys = Object.keys(val).sort();
      pushHeader(5, keys.length, 'container', 'Major 5 map (' + keys.length + ')');
      for (var k = 0; k < keys.length; k++) {
        write(keys[k]);
        write(val[keys[k]]);
      }
    }

    write(value);
    return { bytes: new Uint8Array(bytes), spans: spans };
  }

  function encodeCbor(value) {
    return inspectCbor(value).bytes;
  }

  function decodeCbor(input) {
    var bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    var pos = 0;

    function readArg(ai) {
      if (ai < 24) return ai;
      if (ai === 24) return bytes[pos++];
      if (ai === 25) {
        var u16 = (bytes[pos] << 8) | bytes[pos + 1];
        pos += 2;
        return u16;
      }
      if (ai === 26) {
        var u32 = ((bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]) >>> 0;
        pos += 4;
        return u32;
      }
      throw new Error('Unsupported CBOR additional info: ' + ai);
    }

    function read() {
      var initial = bytes[pos++];
      var major = initial >> 5;
      var ai = initial & 0x1f;

      if (major === 0) return readArg(ai);
      if (major === 1) return -1 - readArg(ai);
      if (major === 3) {
        var slen = readArg(ai);
        var s = utf8Decode(bytes.slice(pos, pos + slen));
        pos += slen;
        return s;
      }
      if (major === 4) {
        var alen = readArg(ai);
        var arr = [];
        for (var i = 0; i < alen; i++) arr.push(read());
        return arr;
      }
      if (major === 5) {
        var mlen = readArg(ai);
        var obj = {};
        for (var m = 0; m < mlen; m++) {
          var key = read();
          obj[key] = read();
        }
        return obj;
      }
      if (major === 7) {
        if (ai === 20) return false;
        if (ai === 21) return true;
        if (ai === 22) return null;
        if (ai === 27) {
          var f = bytesToFloat64(bytes, pos);
          pos += 8;
          return f;
        }
      }
      throw new Error('Unsupported CBOR major=' + major + ' ai=' + ai);
    }

    return read();
  }

  // =========================================================================
  // Interactive Modal UI
  // =========================================================================

  var modalEl = null;

  function renderHexBytes(container, inspection, hoverEl) {
    if (!container) return;
    container.innerHTML = '';
    for (var i = 0; i < inspection.bytes.length; i++) {
      (function (idx) {
        var b = inspection.bytes[idx];
        var span = null;
        for (var s = 0; s < inspection.spans.length; s++) {
          if (idx >= inspection.spans[s].start && idx <= inspection.spans[s].end) {
            span = inspection.spans[s];
            break;
          }
        }
        var el = document.createElement('span');
        el.className = 'mci-byte' + (span ? ' mci-kind-' + span.kind : '');
        var h = b.toString(16).toUpperCase();
        el.textContent = h.length === 1 ? '0' + h : h;
        el.title = span ? span.label : 'Byte ' + idx;
        el.addEventListener('mouseenter', function () {
          if (hoverEl) hoverEl.textContent = span ? span.label : 'Byte ' + idx;
        });
        container.appendChild(el);
      })(i);
    }
  }

  function updateInspector() {
    if (!modalEl) return;
    var inputEl = modalEl.querySelector('#mci-json-input');
    var errEl = modalEl.querySelector('#mci-error');
    var hoverEl = modalEl.querySelector('#mci-hover-bar');
    try {
      var parsed = JSON.parse(inputEl.value);
      errEl.textContent = '';
      var jsonBytes = utf8Encode(JSON.stringify(parsed)).length;
      var mp = inspectMsgPack(parsed);
      var cb = inspectCbor(parsed);

      modalEl.querySelector('#mci-stat-json').textContent = jsonBytes + ' B';
      modalEl.querySelector('#mci-stat-mp').textContent =
        mp.bytes.length + ' B (-' + Math.round((1 - mp.bytes.length / Math.max(1, jsonBytes)) * 100) + '%)';
      modalEl.querySelector('#mci-stat-cbor').textContent =
        cb.bytes.length + ' B (-' + Math.round((1 - cb.bytes.length / Math.max(1, jsonBytes)) * 100) + '%)';

      renderHexBytes(modalEl.querySelector('#mci-mp-hex'), mp, hoverEl);
      renderHexBytes(modalEl.querySelector('#mci-cbor-hex'), cb, hoverEl);
    } catch (err) {
      errEl.textContent = 'Invalid JSON: ' + err.message;
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;
    var overlay = document.createElement('div');
    overlay.id = 'mci-modal';
    overlay.className = 'mci-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'MessagePack and CBOR Binary Stream Inspector');

    overlay.innerHTML =
      '<div class="mci-dialog">' +
        '<header class="mci-header">' +
          '<div>' +
            '<h2>MessagePack & CBOR (RFC 8949) Binary Stream Inspector</h2>' +
            '<p class="mci-subtitle">Compare deterministic tag-byte serialization overhead against JSON</p>' +
          '</div>' +
          '<button type="button" class="mci-close-btn" id="mci-close-btn">Close</button>' +
        '</header>' +
        '<div class="mci-body">' +
          '<textarea id="mci-json-input" class="mci-textarea" rows="5">{"id":42,"score":98.5,"active":true,"tags":["retro","arcade"]}</textarea>' +
          '<div class="mci-error" id="mci-error"></div>' +
          '<div class="mci-stats">' +
            '<div class="mci-stat"><span>JSON</span><strong id="mci-stat-json">0 B</strong></div>' +
            '<div class="mci-stat"><span>MessagePack</span><strong id="mci-stat-mp">0 B</strong></div>' +
            '<div class="mci-stat"><span>CBOR</span><strong id="mci-stat-cbor">0 B</strong></div>' +
          '</div>' +
          '<div class="mci-hover" id="mci-hover-bar">Hover any hex byte to inspect tag/major-type breakdown</div>' +
          '<div class="mci-grid">' +
            '<div class="mci-pane"><h3>MessagePack Hex</h3><div id="mci-mp-hex" class="mci-hex"></div></div>' +
            '<div class="mci-pane"><h3>CBOR (RFC 8949) Hex</h3><div id="mci-cbor-hex" class="mci-hex"></div></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;

    overlay.querySelector('#mci-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });
    overlay.querySelector('#mci-json-input').addEventListener('input', updateInspector);
    updateInspector();
    return overlay;
  }

  function openModal() {
    var overlay = buildModalDOM();
    overlay.classList.add('is-open');
    updateInspector();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    encodeMsgPack: encodeMsgPack,
    decodeMsgPack: decodeMsgPack,
    inspectMsgPack: inspectMsgPack,
    encodeCbor: encodeCbor,
    decodeCbor: decodeCbor,
    inspectCbor: inspectCbor,
    openModal: openModal,
    closeModal: closeModal
  };
});

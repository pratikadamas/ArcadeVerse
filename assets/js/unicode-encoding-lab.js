/**
 * ArcadeVerse - Interactive UTF-8 / UTF-16 Surrogate-Pair & Grapheme-Cluster Byte-Layout Lab
 * Architectural Implementation for Issue #2339
 *
 * - Pure-JS codepoint-to-UTF-8 bit-template encoder (1..4 byte prefixes & 10xxxxxx continuations).
 * - UTF-16 BMP & surrogate-pair (0xD800..0xDFFF) encoder/decoder.
 * - UTF-8 overlong, lone-surrogate, and truncated/invalid byte sequence detector.
 * - JS .length (UTF-16 code units) vs. Unicode codepoint count vs. Intl.Segmenter grapheme clusters.
 * - 100% Pure Vanilla JS; zero external libraries, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUnicodeEncodingLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function toBin8(b) {
    var s = (b & 0xff).toString(2);
    while (s.length < 8) s = '0' + s;
    return s;
  }

  function toHex2(b) {
    var s = (b & 0xff).toString(16).toUpperCase();
    return s.length < 2 ? '0' + s : s;
  }

  function toHex4(u) {
    var s = (u & 0xffff).toString(16).toUpperCase();
    while (s.length < 4) s = '0' + s;
    return '0x' + s;
  }

  function encodeCodePointToUtf8(cp) {
    if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff) {
      throw new Error('Codepoint out of Unicode range: ' + cp);
    }
    if (cp >= 0xd800 && cp <= 0xdfff) {
      throw new Error('Lone surrogate codepoint is invalid in UTF-8: ' + toHex4(cp));
    }

    var bytes;
    var template;
    if (cp <= 0x7f) {
      bytes = [cp];
      template = '0xxxxxxx';
    } else if (cp <= 0x7ff) {
      bytes = [0xc0 | (cp >> 6), 0x80 | (cp & 0x3f)];
      template = '110xxxxx 10xxxxxx';
    } else if (cp <= 0xffff) {
      bytes = [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f)];
      template = '1110xxxx 10xxxxxx 10xxxxxx';
    } else {
      bytes = [
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      ];
      template = '11110xxx 10xxxxxx 10xxxxxx 10xxxxxx';
    }

    return {
      bytes: bytes,
      hex: bytes.map(toHex2),
      binary: bytes.map(toBin8),
      bitTemplate: template,
      byteCount: bytes.length
    };
  }

  function encodeCodePointToUtf16(cp) {
    if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff) {
      throw new Error('Codepoint out of Unicode range: ' + cp);
    }
    if (cp <= 0xffff) {
      return {
        units: [cp],
        hex: [toHex4(cp)],
        isSurrogatePair: false
      };
    }
    var u = cp - 0x10000;
    var hi = 0xd800 + (u >> 10);
    var lo = 0xdc00 + (u & 0x3ff);
    return {
      units: [hi, lo],
      hex: [toHex4(hi), toHex4(lo)],
      isSurrogatePair: true
    };
  }

  function decodeUtf16SurrogatePair(hi, lo) {
    if (hi < 0xd800 || hi > 0xdbff || lo < 0xdc00 || lo > 0xdfff) {
      throw new Error('Invalid UTF-16 surrogate pair');
    }
    return 0x10000 + ((hi - 0xd800) << 10) + (lo - 0xdc00);
  }

  /**
   * Validates raw UTF-8 byte sequence, detecting overlong encodings, invalid lead/continuation
   * bytes, surrogate codepoints, and truncated sequences.
   */
  function validateUtf8Bytes(bytes) {
    var errors = [];
    var codePoints = [];
    var i = 0;

    while (i < bytes.length) {
      var b0 = bytes[i] & 0xff;
      if (b0 <= 0x7f) {
        codePoints.push(b0);
        i += 1;
        continue;
      }

      if (b0 >= 0x80 && b0 <= 0xbf) {
        errors.push('Unexpected continuation byte 0x' + toHex2(b0) + ' at index ' + i);
        i += 1;
        continue;
      }

      if (b0 === 0xc0 || b0 === 0xc1 || b0 >= 0xf5) {
        errors.push('Invalid UTF-8 lead byte 0x' + toHex2(b0) + ' at index ' + i);
        i += 1;
        continue;
      }

      var seqLen = b0 < 0xe0 ? 2 : b0 < 0xf0 ? 3 : 4;
      if (i + seqLen > bytes.length) {
        errors.push('Truncated ' + seqLen + '-byte UTF-8 sequence at index ' + i);
        break;
      }

      var validCont = true;
      for (var c = 1; c < seqLen; c++) {
        if ((bytes[i + c] & 0xc0) !== 0x80) {
          errors.push('Invalid continuation byte at index ' + (i + c));
          validCont = false;
          break;
        }
      }
      if (!validCont) {
        i += 1;
        continue;
      }

      var cp;
      if (seqLen === 2) {
        cp = ((b0 & 0x1f) << 6) | (bytes[i + 1] & 0x3f);
        if (cp < 0x80) errors.push('Overlong 2-byte UTF-8 encoding at index ' + i);
      } else if (seqLen === 3) {
        cp = ((b0 & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f);
        if (cp < 0x800) errors.push('Overlong 3-byte UTF-8 encoding at index ' + i);
        else if (cp >= 0xd800 && cp <= 0xdfff) {
          errors.push('UTF-8 encoded surrogate codepoint at index ' + i);
        }
      } else {
        cp =
          ((b0 & 0x07) << 18) |
          ((bytes[i + 1] & 0x3f) << 12) |
          ((bytes[i + 2] & 0x3f) << 6) |
          (bytes[i + 3] & 0x3f);
        if (cp < 0x10000) errors.push('Overlong 4-byte UTF-8 encoding at index ' + i);
        else if (cp > 0x10ffff) errors.push('Codepoint > U+10FFFF at index ' + i);
      }

      codePoints.push(cp);
      i += seqLen;
    }

    return {
      valid: errors.length === 0,
      errors: errors,
      codePoints: codePoints
    };
  }

  function segmentGraphemes(str) {
    var text = String(str || '');
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      var seg = new Intl.Segmenter('en', { granularity: 'grapheme' });
      var out = [];
      var iter = seg.segment(text)[Symbol.iterator]();
      var step = iter.next();
      while (!step.done) {
        out.push(step.value.segment);
        step = iter.next();
      }
      return out;
    }
    return Array.from(text);
  }

  function analyzeTextEncoding(str) {
    var text = String(str || '');
    var items = [];
    var utf8Total = 0;

    for (var i = 0; i < text.length; ) {
      var cp = text.codePointAt(i);
      var step = cp > 0xffff ? 2 : 1;
      var ch = text.slice(i, i + step);
      var utf8 = encodeCodePointToUtf8(cp);
      var utf16 = encodeCodePointToUtf16(cp);
      utf8Total += utf8.byteCount;
      items.push({
        char: ch,
        codePoint: cp,
        codePointLabel: 'U+' + cp.toString(16).toUpperCase().padStart(4, '0'),
        utf8: utf8,
        utf16: utf16
      });
      i += step;
    }

    var graphemes = segmentGraphemes(text);
    return {
      utf16Length: text.length,
      codePointCount: items.length,
      graphemeCount: graphemes.length,
      utf8ByteLength: utf8Total,
      graphemes: graphemes,
      items: items
    };
  }

  // =========================================================================
  // Interactive Modal UI
  // =========================================================================

  var modalEl = null;

  function renderAnalysis(text) {
    if (!modalEl) return;
    var res = analyzeTextEncoding(text);
    modalEl.querySelector('#uel-len-utf16').textContent = String(res.utf16Length);
    modalEl.querySelector('#uel-len-cp').textContent = String(res.codePointCount);
    modalEl.querySelector('#uel-len-grapheme').textContent = String(res.graphemeCount);
    modalEl.querySelector('#uel-len-utf8').textContent = String(res.utf8ByteLength);

    var listEl = modalEl.querySelector('#uel-cards');
    if (!listEl) return;
    listEl.innerHTML = '';

    for (var i = 0; i < res.items.length; i++) {
      var item = res.items[i];
      var card = document.createElement('div');
      card.className = 'uel-card';
      card.innerHTML =
        '<div class="uel-card-top">' +
          '<span class="uel-glyph">' + item.char + '</span>' +
          '<strong class="uel-cp">' + item.codePointLabel + '</strong>' +
          '<span class="uel-tpl">' + item.utf8.bitTemplate + '</span>' +
        '</div>' +
        '<div class="uel-row"><span>UTF-8 Hex:</span><code>' + item.utf8.hex.join(' ') + '</code></div>' +
        '<div class="uel-row"><span>UTF-8 Bin:</span><code>' + item.utf8.binary.join(' ') + '</code></div>' +
        '<div class="uel-row"><span>UTF-16:</span><code>' +
          item.utf16.hex.join(' ') +
          (item.utf16.isSurrogatePair ? ' (Surrogate Pair)' : '') +
        '</code></div>';
      listEl.appendChild(card);
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;
    var overlay = document.createElement('div');
    overlay.id = 'uel-modal';
    overlay.className = 'uel-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'UTF-8 and UTF-16 Byte-Layout Lab');

    overlay.innerHTML =
      '<div class="uel-dialog">' +
        '<header class="uel-header">' +
          '<div>' +
            '<h2>UTF-8 / UTF-16 Surrogate-Pair & Grapheme-Cluster Lab</h2>' +
            '<p class="uel-subtitle">Inspect bit-level UTF-8 prefixes, UTF-16 surrogates (0xD800..0xDFFF) & grapheme counts</p>' +
          '</div>' +
          '<button type="button" class="uel-close-btn" id="uel-close-btn">Close</button>' +
        '</header>' +
        '<div class="uel-body">' +
          '<div class="uel-input-row">' +
            '<input id="uel-text-input" type="text" class="uel-input" value="A\u00e9\u4e2d\u{1D11E}" aria-label="Text to inspect">' +
            '<button type="button" class="uel-btn" data-sample="e\u0301 + \u{1D538}">Combining + Astral</button>' +
            '<button type="button" class="uel-btn" data-sample="Cafe\u0301 \u2603">3-Byte + Mark</button>' +
          '</div>' +
          '<div class="uel-metrics">' +
            '<div class="uel-stat"><span>JS .length (UTF-16)</span><strong id="uel-len-utf16">0</strong></div>' +
            '<div class="uel-stat"><span>Codepoints</span><strong id="uel-len-cp">0</strong></div>' +
            '<div class="uel-stat"><span>Graphemes</span><strong id="uel-len-grapheme">0</strong></div>' +
            '<div class="uel-stat"><span>UTF-8 Bytes</span><strong id="uel-len-utf8">0</strong></div>' +
          '</div>' +
          '<div class="uel-cards" id="uel-cards"></div>' +
          '<div class="uel-validator">' +
            '<input id="uel-hex-validate" type="text" class="uel-input uel-mono" value="C0 AF" aria-label="UTF-8 hex bytes to validate">' +
            '<button type="button" class="uel-btn" id="uel-validate-btn">Validate UTF-8 Bytes</button>' +
            '<span id="uel-validate-out" class="uel-val-out"></span>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;

    overlay.querySelector('#uel-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    var textInput = overlay.querySelector('#uel-text-input');
    textInput.addEventListener('input', function () {
      renderAnalysis(this.value);
    });

    var sampleBtns = overlay.querySelectorAll('[data-sample]');
    for (var i = 0; i < sampleBtns.length; i++) {
      sampleBtns[i].addEventListener('click', function () {
        textInput.value = this.getAttribute('data-sample');
        renderAnalysis(textInput.value);
      });
    }

    overlay.querySelector('#uel-validate-btn').addEventListener('click', function () {
      var raw = overlay.querySelector('#uel-hex-validate').value.trim().split(/\s+/);
      var bytes = raw.filter(Boolean).map(function (h) { return parseInt(h, 16); });
      var v = validateUtf8Bytes(bytes);
      overlay.querySelector('#uel-validate-out').textContent = v.valid
        ? 'Valid UTF-8 (' + v.codePoints.length + ' codepoints)'
        : v.errors[0];
    });

    renderAnalysis(textInput.value);
    return overlay;
  }

  function openModal() {
    var overlay = buildModalDOM();
    overlay.classList.add('is-open');
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    encodeCodePointToUtf8: encodeCodePointToUtf8,
    encodeCodePointToUtf16: encodeCodePointToUtf16,
    decodeUtf16SurrogatePair: decodeUtf16SurrogatePair,
    validateUtf8Bytes: validateUtf8Bytes,
    segmentGraphemes: segmentGraphemes,
    analyzeTextEncoding: analyzeTextEncoding,
    openModal: openModal,
    closeModal: closeModal
  };
});

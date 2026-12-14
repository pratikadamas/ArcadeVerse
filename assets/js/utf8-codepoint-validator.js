(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Utf8CodepointValidator = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function decodeUtf8(bytes) {
    const codepoints = [];
    const errors = [];
    let i = 0;
    while (i < bytes.length) {
      const b0 = bytes[i];
      if (b0 <= 0x7f) {
        codepoints.push(b0);
        i += 1;
      } else if ((b0 & 0xe0) === 0xc0) {
        if (i + 1 >= bytes.length || (bytes[i + 1] & 0xc0) !== 0x80) {
          errors.push({ offset: i, reason: 'Invalid 2-byte continuation' });
          i += 1; continue;
        }
        const cp = ((b0 & 0x1f) << 6) | (bytes[i + 1] & 0x3f);
        if (cp < 0x80) errors.push({ offset: i, reason: 'Overlong 2-byte encoding' });
        else codepoints.push(cp);
        i += 2;
      } else if ((b0 & 0xf0) === 0xe0) {
        if (i + 2 >= bytes.length || (bytes[i + 1] & 0xc0) !== 0x80 || (bytes[i + 2] & 0xc0) !== 0x80) {
          errors.push({ offset: i, reason: 'Invalid 3-byte continuation' });
          i += 1; continue;
        }
        const cp = ((b0 & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f);
        if (cp < 0x800) errors.push({ offset: i, reason: 'Overlong 3-byte encoding' });
        else if (cp >= 0xd800 && cp <= 0xdfff) errors.push({ offset: i, reason: 'UTF-16 surrogate in UTF-8' });
        else codepoints.push(cp);
        i += 3;
      } else if ((b0 & 0xf8) === 0xf0) {
        if (i + 3 >= bytes.length || (bytes[i + 1] & 0xc0) !== 0x80 || (bytes[i + 2] & 0xc0) !== 0x80 || (bytes[i + 3] & 0xc0) !== 0x80) {
          errors.push({ offset: i, reason: 'Invalid 4-byte continuation' });
          i += 1; continue;
        }
        const cp = ((b0 & 0x07) << 18) | ((bytes[i + 1] & 0x3f) << 12) | ((bytes[i + 2] & 0x3f) << 6) | (bytes[i + 3] & 0x3f);
        if (cp < 0x10000 || cp > 0x10ffff) errors.push({ offset: i, reason: 'Out-of-range 4-byte codepoint' });
        else codepoints.push(cp);
        i += 4;
      } else {
        errors.push({ offset: i, reason: 'Invalid UTF-8 lead byte' });
        i += 1;
      }
    }
    return { codepoints, errors, valid: errors.length === 0 };
  }

  var _modal = null;
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-utf8-lab-modal';
    _modal.innerHTML = '<div class="av-utf8-lab"><div class="av-utf8-lab-head"><h2 class="av-utf8-lab-title">RFC 3629 UTF-8 Stream Validator</h2><button class="av-utf8-lab-close" aria-label="Close">x</button></div><div class="av-utf8-lab-body"><input class="av-utf8-lab-input" id="av-u8-in" value="41 E2 82 AC F0 9F 9A 80"><pre class="av-utf8-lab-out" id="av-u8-out"></pre></div><div class="av-utf8-lab-stats"><span>Overlong &amp; Surrogate Guard</span><span>Bit-Level Multi-Byte Decoder</span></div></div>';
    document.body.appendChild(_modal);
    _modal.querySelector('.av-utf8-lab-close').addEventListener('click', closeModal);
    var inp = _modal.querySelector('#av-u8-in');
    var out = _modal.querySelector('#av-u8-out');
    function update() {
      var hex = inp.value.trim().split(/\s+/).filter(Boolean).map(function (h) { return parseInt(h, 16) & 0xff; });
      var res = decodeUtf8(hex);
      out.textContent = JSON.stringify({
        valid: res.valid,
        codepoints: res.codepoints.map(function (cp) { return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0'); }),
        errors: res.errors
      }, null, 2);
    }
    inp.addEventListener('input', update);
    update();
  }

  return { decodeUtf8, openModal, closeModal };
}));

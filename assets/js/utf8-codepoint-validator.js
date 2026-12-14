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

  return { decodeUtf8 };
}));

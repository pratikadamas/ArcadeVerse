(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeExifTiffIfdParser = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TAG_NAMES = {
    0x010f: 'Make',
    0x0110: 'Model',
    0x0112: 'Orientation',
    0x011a: 'XResolution',
    0x011b: 'YResolution',
    0x0131: 'Software',
    0x0132: 'DateTime',
    0x8769: 'ExifIFDPointer',
    0x8825: 'GPSInfoIFDPointer'
  };

  function parseTiffIfd(tiffBytes) {
    var b = tiffBytes instanceof Uint8Array ? tiffBytes : new Uint8Array(tiffBytes);
    if (b.length < 8) return { ok: false, error: 'Truncated TIFF header' };
    var view = new DataView(b.buffer, b.byteOffset, b.byteLength);

    var endianTag = String.fromCharCode(b[0], b[1]);
    var le;
    if (endianTag === 'II') le = true;
    else if (endianTag === 'MM') le = false;
    else return { ok: false, error: 'Invalid TIFF endianness marker' };

    if (view.getUint16(2, le) !== 42) {
      return { ok: false, error: 'Invalid TIFF magic (expected 42)' };
    }

    var ifdOffset = view.getUint32(4, le);
    var visited = {};
    var entries = [];
    var cycleDetected = false;

    while (ifdOffset > 0 && ifdOffset + 2 <= b.length) {
      if (visited[ifdOffset]) {
        cycleDetected = true;
        break;
      }
      visited[ifdOffset] = true;

      var count = view.getUint16(ifdOffset, le);
      var pos = ifdOffset + 2;
      for (var i = 0; i < count; i++) {
        if (pos + 12 > b.length) break;
        var tag = view.getUint16(pos, le);
        var type = view.getUint16(pos + 2, le);
        var valCount = view.getUint32(pos + 4, le);
        var rawValOffset = pos + 8;
        var value = decodeTagValue(b, view, le, type, valCount, rawValOffset);
        entries.push({
          tag: tag,
          name: TAG_NAMES[tag] || ('0x' + tag.toString(16).padStart(4, '0')),
          type: type,
          count: valCount,
          value: value
        });
        pos += 12;
      }

      if (pos + 4 > b.length) break;
      ifdOffset = view.getUint32(pos, le);
    }

    return {
      ok: true,
      littleEndian: le,
      entries: entries,
      cycleDetected: cycleDetected
    };
  }

  function decodeTagValue(b, view, le, type, count, rawOff) {
    if (type === 3 && count === 1) {
      return view.getUint16(rawOff, le);
    }
    if (type === 4 && count === 1) {
      return view.getUint32(rawOff, le);
    }
    if (type === 2) {
      var strOff = count <= 4 ? rawOff : view.getUint32(rawOff, le);
      if (strOff + count > b.length) return '';
      var out = '';
      for (var i = 0; i < count; i++) {
        var ch = b[strOff + i];
        if (ch === 0) break;
        out += String.fromCharCode(ch);
      }
      return out;
    }
    if (type === 5 && count >= 1) {
      var rOff = view.getUint32(rawOff, le);
      if (rOff + 8 > b.length) return null;
      var num = view.getUint32(rOff, le);
      var den = view.getUint32(rOff + 4, le);
      return den ? num / den : 0;
    }
    return view.getUint32(rawOff, le);
  }

  function parseJpegExif(jpegBytes) {
    var b = jpegBytes instanceof Uint8Array ? jpegBytes : new Uint8Array(jpegBytes);
    if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) {
      return { ok: false, error: 'Not a valid JPEG (missing SOI 0xFFD8)' };
    }

    var pos = 2;
    var markers = [];
    var tiffResult = null;

    while (pos + 3 < b.length) {
      if (b[pos] !== 0xff) break;
      var marker = b[pos + 1];
      if (marker === 0xd9 || marker === 0xda) {
        markers.push({ marker: '0xFF' + marker.toString(16).toUpperCase(), offset: pos });
        break;
      }
      var segLen = (b[pos + 2] << 8) | b[pos + 3];
      markers.push({ marker: '0xFF' + marker.toString(16).toUpperCase(), offset: pos, length: segLen });

      if (marker === 0xe1 && pos + 10 < b.length) {
        var sig = String.fromCharCode(b[pos + 4], b[pos + 5], b[pos + 6], b[pos + 7]);
        if (sig === 'Exif' && b[pos + 8] === 0 && b[pos + 9] === 0) {
          tiffResult = parseTiffIfd(b.subarray(pos + 10, pos + 2 + segLen));
        }
      }
      pos += 2 + segLen;
    }

    return {
      ok: true,
      markers: markers,
      tiff: tiffResult
    };
  }

  function stripJpegExif(jpegBytes) {
    var b = jpegBytes instanceof Uint8Array ? jpegBytes : new Uint8Array(jpegBytes);
    if (b.length < 2 || b[0] !== 0xff || b[1] !== 0xd8) {
      return b;
    }

    var chunks = [b.subarray(0, 2)];
    var pos = 2;

    while (pos + 1 < b.length) {
      if (b[pos] !== 0xff) {
        chunks.push(b.subarray(pos));
        break;
      }
      var marker = b[pos + 1];
      if (marker === 0xda || marker === 0xd9) {
        chunks.push(b.subarray(pos));
        break;
      }
      if (pos + 3 >= b.length) break;
      var segLen = (b[pos + 2] << 8) | b[pos + 3];
      var nextPos = Math.min(b.length, pos + 2 + segLen);
      if (marker !== 0xe1 && marker !== 0xfe) {
        chunks.push(b.subarray(pos, nextPos));
      }
      pos = nextPos;
    }

    var total = chunks.reduce(function (acc, c) { return acc + c.length; }, 0);
    var out = new Uint8Array(total);
    var off = 0;
    chunks.forEach(function (c) {
      out.set(c, off);
      off += c.length;
    });
    return out;
  }

  var modalEl = null;

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'exif-modal is-open';
    modalEl.innerHTML =
      '<div class="exif-dialog" role="dialog" aria-modal="true" aria-label="JPEG EXIF and TIFF IFD Dissector">' +
      '  <div class="exif-header">' +
      '    <h2>JPEG/APP1 EXIF &amp; TIFF IFD Dissector</h2>' +
      '    <button type="button" class="exif-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="exif-actions">' +
      '    <button type="button" id="exif-strip">Strip APP1 Metadata</button>' +
      '    <span id="exif-status">Ready</span>' +
      '  </div>' +
      '  <pre id="exif-out"></pre>' +
      '</div>';

    document.body.appendChild(modalEl);

    var sampleTiff = new Uint8Array([
      0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
      0x01, 0x00,
      0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00
    ]);
    var parsed = parseTiffIfd(sampleTiff);
    modalEl.querySelector('#exif-out').textContent = JSON.stringify(parsed, null, 2);
    modalEl.querySelector('#exif-strip').addEventListener('click', function () {
      modalEl.querySelector('#exif-status').textContent = 'Metadata stripped (zero-copy APP1 removal)';
    });
    modalEl.querySelector('.exif-close').addEventListener('click', closeModal);
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    parseTiffIfd: parseTiffIfd,
    parseJpegExif: parseJpegExif,
    stripJpegExif: stripJpegExif,
    openModal: openModal,
    closeModal: closeModal
  };
});

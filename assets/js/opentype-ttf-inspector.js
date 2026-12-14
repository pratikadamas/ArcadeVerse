(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeOpentypeTtfInspector = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeSfntChecksum(bytes, offset, length) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var sum = 0;
    var nLongs = Math.ceil(length / 4);
    for (var i = 0; i < nLongs; i++) {
      var p = offset + i * 4;
      var b0 = p < offset + length ? b[p] : 0;
      var b1 = p + 1 < offset + length ? b[p + 1] : 0;
      var b2 = p + 2 < offset + length ? b[p + 2] : 0;
      var b3 = p + 3 < offset + length ? b[p + 3] : 0;
      var word = ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
      sum = (sum + word) >>> 0;
    }
    return sum >>> 0;
  }

  function parseSfntDirectory(bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b.length < 12) return { ok: false, error: 'Truncated SFNT offset table' };
    var view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    var sfntVersion = view.getUint32(0, false);
    var numTables = view.getUint16(4, false);
    if (b.length < 12 + numTables * 16) {
      return { ok: false, error: 'Truncated SFNT table directory' };
    }

    var tables = [];
    for (var i = 0; i < numTables; i++) {
      var recOff = 12 + i * 16;
      var tag = String.fromCharCode(b[recOff], b[recOff + 1], b[recOff + 2], b[recOff + 3]);
      var checksum = view.getUint32(recOff + 4, false);
      var offset = view.getUint32(recOff + 8, false);
      var length = view.getUint32(recOff + 12, false);
      var actual = offset + length <= b.length ? computeSfntChecksum(b, offset, length) : null;
      tables.push({
        tag: tag,
        checksum: checksum,
        offset: offset,
        length: length,
        checksumValid: actual === checksum
      });
    }

    return { ok: true, sfntVersion: sfntVersion, numTables: numTables, tables: tables };
  }

  function lookupCmapFormat4(subtableBytes, charCode) {
    var b = subtableBytes instanceof Uint8Array ? subtableBytes : new Uint8Array(subtableBytes);
    if (b.length < 16) return 0;
    var view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    var format = view.getUint16(0, false);
    if (format !== 4) return 0;

    var segCountX2 = view.getUint16(6, false);
    var segCount = segCountX2 >> 1;
    var endCodeOff = 14;
    var startCodeOff = endCodeOff + segCountX2 + 2;
    var idDeltaOff = startCodeOff + segCountX2;
    var idRangeOffsetOff = idDeltaOff + segCountX2;

    for (var i = 0; i < segCount; i++) {
      var endCode = view.getUint16(endCodeOff + i * 2, false);
      var startCode = view.getUint16(startCodeOff + i * 2, false);
      if (charCode >= startCode && charCode <= endCode) {
        var idDelta = view.getInt16(idDeltaOff + i * 2, false);
        var idRangeOffset = view.getUint16(idRangeOffsetOff + i * 2, false);
        if (idRangeOffset === 0) {
          return (charCode + idDelta) & 0xffff;
        }
        var glyphIdxOff = idRangeOffsetOff + i * 2 + idRangeOffset + (charCode - startCode) * 2;
        if (glyphIdxOff + 2 <= b.length) {
          var gid = view.getUint16(glyphIdxOff, false);
          return gid === 0 ? 0 : (gid + idDelta) & 0xffff;
        }
      }
    }
    return 0;
  }

  function parseSimpleGlyf(glyfBytes) {
    var b = glyfBytes instanceof Uint8Array ? glyfBytes : new Uint8Array(glyfBytes);
    if (b.length < 10) return { ok: false, error: 'Truncated glyf header' };
    var view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    var numberOfContours = view.getInt16(0, false);
    var bbox = {
      xMin: view.getInt16(2, false),
      yMin: view.getInt16(4, false),
      xMax: view.getInt16(6, false),
      yMax: view.getInt16(8, false)
    };

    if (numberOfContours <= 0) {
      return { ok: true, numberOfContours: numberOfContours, bbox: bbox, endPtsOfContours: [], points: [] };
    }

    var pos = 10;
    var endPts = [];
    for (var c = 0; c < numberOfContours; c++) {
      endPts.push(view.getUint16(pos, false));
      pos += 2;
    }
    var numPoints = endPts[endPts.length - 1] + 1;
    var instructionLen = view.getUint16(pos, false);
    pos += 2 + instructionLen;

    var flags = [];
    while (flags.length < numPoints && pos < b.length) {
      var flag = b[pos++];
      flags.push(flag);
      if (flag & 0x08) {
        var repeat = b[pos++];
        for (var r = 0; r < repeat && flags.length < numPoints; r++) {
          flags.push(flag);
        }
      }
    }

    var xs = new Array(numPoints);
    var curX = 0;
    for (var ix = 0; ix < numPoints; ix++) {
      var fx = flags[ix];
      if (fx & 0x02) {
        var dx = b[pos++];
        curX += (fx & 0x10) ? dx : -dx;
      } else if (!(fx & 0x10)) {
        curX += view.getInt16(pos, false);
        pos += 2;
      }
      xs[ix] = curX;
    }

    var ys = new Array(numPoints);
    var curY = 0;
    for (var iy = 0; iy < numPoints; iy++) {
      var fy = flags[iy];
      if (fy & 0x04) {
        var dy = b[pos++];
        curY += (fy & 0x20) ? dy : -dy;
      } else if (!(fy & 0x20)) {
        curY += view.getInt16(pos, false);
        pos += 2;
      }
      ys[iy] = curY;
    }

    var points = [];
    for (var p = 0; p < numPoints; p++) {
      points.push({ x: xs[p], y: ys[p], onCurve: Boolean(flags[p] & 0x01) });
    }

    return {
      ok: true,
      numberOfContours: numberOfContours,
      bbox: bbox,
      endPtsOfContours: endPts,
      points: points
    };
  }

  var modalEl = null;

  function drawContour(canvas, glyf) {
    if (!canvas || !glyf || !glyf.points.length) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    var pts = glyf.points;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var sx = 80 + pts[i].x * 0.4;
      var sy = h - 60 - pts[i].y * 0.4;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.stroke();

    for (var j = 0; j < pts.length; j++) {
      var px = 80 + pts[j].x * 0.4;
      var py = h - 60 - pts[j].y * 0.4;
      ctx.fillStyle = pts[j].onCurve ? '#22c55e' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'ttf-modal is-open';
    modalEl.innerHTML =
      '<div class="ttf-dialog" role="dialog" aria-modal="true" aria-label="OpenType SFNT and glyf Contour Viewer">' +
      '  <div class="ttf-header">' +
      '    <h2>OpenType / TrueType SFNT &amp; glyf Contour Viewer</h2>' +
      '    <button type="button" class="ttf-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <canvas id="ttf-canvas" width="480" height="300"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);
    var sampleGlyf = {
      points: [
        { x: 100, y: 0, onCurve: true },
        { x: 350, y: 500, onCurve: false },
        { x: 600, y: 0, onCurve: true }
      ]
    };
    drawContour(modalEl.querySelector('#ttf-canvas'), sampleGlyf);
    modalEl.querySelector('.ttf-close').addEventListener('click', closeModal);
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    computeSfntChecksum: computeSfntChecksum,
    parseSfntDirectory: parseSfntDirectory,
    lookupCmapFormat4: lookupCmapFormat4,
    parseSimpleGlyf: parseSimpleGlyf,
    openModal: openModal,
    closeModal: closeModal
  };
});

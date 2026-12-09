(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSqlitePageInspector = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SQLITE_MAGIC = "SQLite format 3\0";

  function readVarint(bytes, offset) {
    var val = 0;
    var len = 0;
    for (var i = 0; i < 9; i++) {
      var b = bytes[offset + i];
      len++;
      if (i === 8) {
        val = val * 256 + b;
        break;
      }
      val = val * 128 + (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return { value: val, length: len };
  }

  function encodeVarint(value) {
    var v = Math.max(0, Math.floor(value));
    if (v <= 0x7f) return new Uint8Array([v]);
    var parts = [];
    parts.push(v & 0x7f);
    v = Math.floor(v / 128);
    while (v > 0) {
      parts.push((v & 0x7f) | 0x80);
      v = Math.floor(v / 128);
    }
    parts.reverse();
    return new Uint8Array(parts);
  }

  function serialTypeSize(st) {
    if (st === 0 || st === 8 || st === 9) return 0;
    if (st === 1) return 1;
    if (st === 2) return 2;
    if (st === 3) return 3;
    if (st === 4) return 4;
    if (st === 5) return 6;
    if (st === 6 || st === 7) return 8;
    if (st >= 12) {
      return st % 2 === 0 ? (st - 12) / 2 : (st - 13) / 2;
    }
    return 0;
  }

  function parseDbHeader(bytes) {
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var magic = "";
    for (var i = 0; i < 16; i++) {
      magic += String.fromCharCode(bytes[i]);
    }
    var rawPageSize = view.getUint16(16, false);
    var pageSize = rawPageSize === 1 ? 65536 : rawPageSize;
    return {
      magic: magic,
      validMagic: magic === SQLITE_MAGIC,
      pageSize: pageSize,
      writeVersion: bytes[18],
      readVersion: bytes[19],
      pageCount: view.getUint32(28, false),
      textEncoding: view.getUint32(56, false)
    };
  }

  function parseBTreePage(bytes, pageOffset, isPage1) {
    var hdrOff = pageOffset + (isPage1 ? 100 : 0);
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var pageType = bytes[hdrOff];
    var cellCount = view.getUint16(hdrOff + 3, false);
    var cellContentStart = view.getUint16(hdrOff + 5, false) || 65536;
    var ptrArrayOff = hdrOff + (pageType === 0x0d || pageType === 0x0a ? 8 : 12);

    var cellPointers = [];
    var cells = [];
    for (var i = 0; i < cellCount; i++) {
      var ptr = view.getUint16(ptrArrayOff + i * 2, false);
      cellPointers.push(ptr);
      if (pageType === 0x0d) {
        var pos = pageOffset + ptr;
        var pLen = readVarint(bytes, pos);
        pos += pLen.length;
        var rowid = readVarint(bytes, pos);
        pos += rowid.length;
        var recStart = pos;
        var recHdrLen = readVarint(bytes, pos);
        var hdrEnd = recStart + recHdrLen.value;
        pos += recHdrLen.length;
        var serialTypes = [];
        while (pos < hdrEnd) {
          var st = readVarint(bytes, pos);
          serialTypes.push(st.value);
          pos += st.length;
        }
        var totalPayloadBytes = serialTypes.reduce(function (acc, s) {
          return acc + serialTypeSize(s);
        }, 0);
        cells.push({
          index: i,
          offset: pageOffset + ptr,
          endOffset: hdrEnd + totalPayloadBytes,
          payloadSize: pLen.value,
          rowid: rowid.value,
          serialTypes: serialTypes
        });
      }
    }

    return {
      pageType: pageType,
      cellCount: cellCount,
      cellContentStart: cellContentStart,
      cellPointers: cellPointers,
      cells: cells
    };
  }

  function buildSampleDbBuffer() {
    var buf = new Uint8Array(512);
    var view = new DataView(buf.buffer);
    for (var i = 0; i < SQLITE_MAGIC.length; i++) {
      buf[i] = SQLITE_MAGIC.charCodeAt(i);
    }
    view.setUint16(16, 512, false);
    buf[18] = 1;
    buf[19] = 1;
    view.setUint32(28, 1, false);
    view.setUint32(56, 1, false);

    // Page 1 B-Tree Leaf Table header at offset 100
    buf[100] = 0x0d;
    view.setUint16(103, 2, false); // 2 cells
    view.setUint16(105, 460, false);

    // Cell 0 at offset 480: payload=7, rowid=1, hdrLen=3, st=[1 (1B int), 17 (2B text)]
    view.setUint16(108, 480, false);
    buf[480] = 7;
    buf[481] = 1;
    buf[482] = 3;
    buf[483] = 1;
    buf[484] = 17;
    buf[485] = 42;
    buf[486] = 65; // 'A'
    buf[487] = 86; // 'V'

    // Cell 1 at offset 460: payload=7, rowid=2, hdrLen=3, st=[1 (1B int), 17 (2B text)]
    view.setUint16(110, 460, false);
    buf[460] = 7;
    buf[461] = 2;
    buf[462] = 3;
    buf[463] = 1;
    buf[464] = 17;
    buf[465] = 99;
    buf[466] = 68; // 'D'
    buf[467] = 66; // 'B'

    return buf;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    buf: null,
    selectedCell: 0
  };

  function renderHexAndCells() {
    if (typeof document === "undefined" || !state.buf) return;
    var hdr = parseDbHeader(state.buf);
    var page = parseBTreePage(state.buf, 0, true);
    var cell = page.cells[state.selectedCell] || null;

    var hexEl = document.getElementById("spi-hex");
    if (hexEl) {
      var html = "";
      for (var i = 0; i < state.buf.length; i++) {
        var bHex = state.buf[i].toString(16).padStart(2, "0");
        var inCell = cell && i >= cell.offset && i < cell.endOffset;
        var inHdr = i < 100;
        var cls = inCell ? "spi-b spi-cell-hl" : inHdr ? "spi-b spi-hdr-hl" : "spi-b";
        html += '<span class="' + cls + '">' + bHex + "</span> ";
        if ((i + 1) % 16 === 0) html += "\n";
      }
      hexEl.innerHTML = html;
    }

    var infoEl = document.getElementById("spi-info");
    if (infoEl) {
      infoEl.textContent =
        "Magic: " +
        (hdr.validMagic ? "OK" : "INVALID") +
        " | PageSize: " +
        hdr.pageSize +
        " | Cells: " +
        page.cellCount +
        (cell ? " | Selected RowID: " + cell.rowid + " (" + cell.offset + ".." + cell.endOffset + ")" : "");
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.buf = buildSampleDbBuffer();
    var page = parseBTreePage(state.buf, 0, true);

    var modal = document.createElement("div");
    modal.className = "spi-modal";
    var cellBtns = page.cells
      .map(function (c) {
        return '<button class="spi-btn" data-cell="' + c.index + '">Cell #' + c.index + " (RowID " + c.rowid + ")</button>";
      })
      .join("");

    modal.innerHTML =
      '<div class="spi-panel">' +
      '  <div class="spi-header">' +
      '    <h2 class="spi-title">SQLite B-Tree Page & Varint Inspector</h2>' +
      '    <button class="spi-close-btn" id="spi-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="spi-body">' +
      '    <pre class="spi-hex" id="spi-hex"></pre>' +
      '    <div class="spi-controls">' +
      '      <div class="spi-group">' +
      '        <div class="spi-label">B-Tree Cells</div>' +
      cellBtns +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="spi-stats"><span id="spi-info">Ready</span><span>100-byte Header + 0x0D Leaf</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    modal.querySelectorAll(".spi-btn[data-cell]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.selectedCell = parseInt(btn.getAttribute("data-cell"), 10);
        renderHexAndCells();
      });
    });
    document.getElementById("spi-close-btn").addEventListener("click", closeModal);
    renderHexAndCells();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    SQLITE_MAGIC: SQLITE_MAGIC,
    readVarint: readVarint,
    encodeVarint: encodeVarint,
    serialTypeSize: serialTypeSize,
    parseDbHeader: parseDbHeader,
    parseBTreePage: parseBTreePage,
    buildSampleDbBuffer: buildSampleDbBuffer,
    openModal: openModal,
    closeModal: closeModal
  };
});

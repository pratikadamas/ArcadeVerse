/**
 * assets/js/binary-hex-inspector.js
 * Client-Side Binary Hex-Dump & Endianness Struct Byte-Stream Inspector Engine
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BinaryHexInspector = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Synthetic sample binary headers
  const SAMPLE_BUFFERS = {
    'png': new Uint8Array([
      0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, // PNG Magic Signature
      0x00, 0x00, 0x00, 0x0D,                         // IHDR chunk length (13)
      0x49, 0x48, 0x44, 0x52,                         // "IHDR"
      0x00, 0x00, 0x03, 0x20,                         // Width: 800
      0x00, 0x00, 0x02, 0x58,                         // Height: 600
      0x08, 0x06, 0x00, 0x00, 0x00,                   // 8-bit, RGBA, deflated
      0x5D, 0x88, 0x7B, 0x0D                          // CRC32
    ]),
    'wav': new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // "RIFF"
      0x24, 0x08, 0x00, 0x00, // Chunk size
      0x57, 0x41, 0x56, 0x45, // "WAVE"
      0x66, 0x6D, 0x74, 0x20, // "fmt "
      0x10, 0x00, 0x00, 0x00, // Subchunk1Size (16 for PCM)
      0x01, 0x00,             // AudioFormat (1 = PCM)
      0x02, 0x00,             // NumChannels (2 = Stereo)
      0x44, 0xAC, 0x00, 0x00, // SampleRate (44100 Hz)
      0x10, 0xB1, 0x02, 0x00  // ByteRate
    ])
  };

  // Decode Multi-Type Struct at offset with specified endianness
  function decodeStructAtOffset(buffer, offset, isLittleEndian = true) {
    const view = new DataView(buffer instanceof ArrayBuffer ? buffer : buffer.buffer);
    const len = buffer.byteLength;
    const res = {
      offset,
      endian: isLittleEndian ? 'Little-Endian (LE)' : 'Big-Endian (BE)',
      int8: null,
      uint8: null,
      int16: null,
      uint16: null,
      int32: null,
      uint32: null,
      float32: null,
      float64: null,
      binary8: null
    };

    if (offset < 0 || offset >= len) return res;

    res.int8 = view.getInt8(offset);
    res.uint8 = view.getUint8(offset);
    res.binary8 = '0b' + res.uint8.toString(2).padStart(8, '0');

    if (offset + 2 <= len) {
      res.int16 = view.getInt16(offset, isLittleEndian);
      res.uint16 = view.getUint16(offset, isLittleEndian);
    }
    if (offset + 4 <= len) {
      res.int32 = view.getInt32(offset, isLittleEndian);
      res.uint32 = view.getUint32(offset, isLittleEndian);
      res.float32 = view.getFloat32(offset, isLittleEndian);
    }
    if (offset + 8 <= len) {
      res.float64 = view.getFloat64(offset, isLittleEndian);
    }

    return res;
  }

  // Hex Search in byte buffer
  function searchBytes(buffer, patternBytes) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const pat = patternBytes instanceof Uint8Array ? patternBytes : new Uint8Array(patternBytes);
    const matches = [];

    if (pat.length === 0 || bytes.length < pat.length) return matches;

    for (let i = 0; i <= bytes.length - pat.length; i++) {
      let matched = true;
      for (let j = 0; j < pat.length; j++) {
        if (bytes[i + j] !== pat[j]) {
          matched = false;
          break;
        }
      }
      if (matched) matches.push(i);
    }
    return matches;
  }

  // Generate paginated hex dump rows (16 bytes per row)
  function formatHexDump(buffer, startRow = 0, rowCount = 32) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const rows = [];
    const totalRows = Math.ceil(bytes.length / 16);
    const endRow = Math.min(totalRows, startRow + rowCount);

    for (let r = startRow; r < endRow; r++) {
      const offset = r * 16;
      const offsetStr = offset.toString(16).padStart(8, '0').toUpperCase();
      const hexList = [];
      let asciiStr = '';

      for (let c = 0; c < 16; c++) {
        const idx = offset + c;
        if (idx < bytes.length) {
          const b = bytes[idx];
          hexList.push({
            idx,
            hex: b.toString(16).padStart(2, '0').toUpperCase(),
            char: (b >= 32 && b <= 126) ? String.fromCharCode(b) : '.'
          });
          asciiStr += (b >= 32 && b <= 126) ? String.fromCharCode(b) : '.';
        } else {
          hexList.push(null);
          asciiStr += ' ';
        }
      }

      rows.push({
        offset,
        offsetStr,
        bytes: hexList,
        ascii: asciiStr
      });
    }

    return {
      rows,
      totalRows,
      totalBytes: bytes.length
    };
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="bhi-workbench">
        <div class="bhi-header">
          <div class="bhi-title">Client-Side Binary Hex-Dump & Endianness Inspector</div>
        </div>
        <div class="bhi-controls-bar">
          <select id="bhi-sample-select" class="bhi-btn">
            <option value="png">Sample: PNG Header</option>
            <option value="wav">Sample: WAV Header</option>
          </select>
          <button class="bhi-btn" id="bhi-btn-endian">Toggle Endian (Little-Endian)</button>
          <input type="text" id="bhi-search-input" placeholder="Search hex (e.g. 49 48) or ASCII" style="background:var(--bhi-bg); border:1px solid var(--bhi-border); color:#fff; padding:0.35rem 0.6rem; border-radius:4px; font-family:monospace; font-size:0.8rem; width:220px;">
        </div>
        <div class="bhi-grid-layout">
          <div class="bhi-hex-container" id="bhi-hex-view"></div>
          <div class="bhi-inspector-card">
            <div class="bhi-card-title">DataView Struct Decoder</div>
            <div id="bhi-struct-info" style="font-family:monospace; font-size:0.75rem; color:#8b949e;">
              Selected Offset: 0x00000000
            </div>
            <table class="bhi-struct-table">
              <tbody id="bhi-struct-body"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    const hexView = container.querySelector('#bhi-hex-view');
    const structBody = container.querySelector('#bhi-struct-body');
    const structInfo = container.querySelector('#bhi-struct-info');
    const sampleSel = container.querySelector('#bhi-sample-select');
    const endianBtn = container.querySelector('#bhi-btn-endian');

    let currentBuffer = SAMPLE_BUFFERS['png'];
    let selectedOffset = 0;
    let isLittleEndian = true;

    function renderDump() {
      const dump = formatHexDump(currentBuffer, 0, 64);
      let html = '';

      for (const row of dump.rows) {
        html += `<div class="bhi-row">`;
        html += `<span class="bhi-offset">${row.offsetStr}:</span>`;

        html += `<span class="bhi-hex-bytes">`;
        for (let i = 0; i < 16; i++) {
          const item = row.bytes[i];
          if (item) {
            const isSel = item.idx === selectedOffset;
            html += `<span class="bhi-byte ${isSel ? 'selected' : ''}" data-idx="${item.idx}">${item.hex}</span> `;
          } else {
            html += `   `;
          }
        }
        html += `</span>`;

        html += `<span class="bhi-ascii-col">| `;
        for (let i = 0; i < 16; i++) {
          const item = row.bytes[i];
          if (item) {
            const isSel = item.idx === selectedOffset;
            html += `<span class="bhi-ascii-char ${isSel ? 'selected' : ''}" data-idx="${item.idx}">${item.char}</span>`;
          }
        }
        html += ` |</span>`;

        html += `</div>`;
      }

      hexView.innerHTML = html;

      // Bind selection clicks
      hexView.querySelectorAll('[data-idx]').forEach(el => {
        el.addEventListener('click', (e) => {
          selectedOffset = parseInt(el.getAttribute('data-idx'), 10);
          renderDump();
          renderStruct();
        });
      });
    }

    function renderStruct() {
      const decoded = decodeStructAtOffset(currentBuffer, selectedOffset, isLittleEndian);
      structInfo.textContent = `Offset: 0x${selectedOffset.toString(16).padStart(8, '0').toUpperCase()} (${selectedOffset}) | ${decoded.endian}`;

      const rows = [
        ['Int8', decoded.int8],
        ['Uint8', decoded.uint8],
        ['Binary (8b)', decoded.binary8],
        ['Int16', decoded.int16 !== null ? decoded.int16 : '-'],
        ['Uint16', decoded.uint16 !== null ? decoded.uint16 : '-'],
        ['Int32', decoded.int32 !== null ? decoded.int32 : '-'],
        ['Uint32', decoded.uint32 !== null ? decoded.uint32 : '-'],
        ['Float32', decoded.float32 !== null ? decoded.float32.toExponential(4) : '-'],
        ['Float64', decoded.float64 !== null ? decoded.float64.toExponential(6) : '-']
      ];

      structBody.innerHTML = rows.map(([name, val]) => `
        <tr>
          <td class="type-name">${name}</td>
          <td>${val}</td>
        </tr>
      `).join('');
    }

    sampleSel.addEventListener('change', (e) => {
      currentBuffer = SAMPLE_BUFFERS[e.target.value];
      selectedOffset = 0;
      renderDump();
      renderStruct();
    });

    endianBtn.addEventListener('click', () => {
      isLittleEndian = !isLittleEndian;
      endianBtn.textContent = `Toggle Endian (${isLittleEndian ? 'Little-Endian' : 'Big-Endian'})`;
      renderStruct();
    });

    renderDump();
    renderStruct();

    return {
      setBuffer: (buf) => {
        currentBuffer = buf;
        selectedOffset = 0;
        renderDump();
        renderStruct();
      }
    };
  }

  return {
    SAMPLE_BUFFERS,
    decodeStructAtOffset,
    searchBytes,
    formatHexDump,
    initWorkbench
  };
});

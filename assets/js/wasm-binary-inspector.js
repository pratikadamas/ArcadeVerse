/**
 * ArcadeVerse - Pure-JS WebAssembly (WASM) Binary Module Section & LEB128 Opcode Disassembler
 * Architectural Implementation for Issue #2337
 *
 * - Pure-JS Uint8Array WASM binary parser decoding magic/version headers, LEB128 signed/unsigned
 *   varints, Type/Import/Function/Memory/Export/Code sections, and MVP stack opcodes.
 * - Generates WAT-like disassembly and exact byte-offset section tables for built-in or uploaded .wasm files.
 * - 100% Pure Vanilla JS; zero external libraries, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeWasmBinaryInspector = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SECTION_NAMES = {
    0: 'Custom',
    1: 'Type',
    2: 'Import',
    3: 'Function',
    4: 'Table',
    5: 'Memory',
    6: 'Global',
    7: 'Export',
    8: 'Start',
    9: 'Element',
    10: 'Code',
    11: 'Data'
  };

  var VAL_TYPES = {
    0x7f: 'i32',
    0x7e: 'i64',
    0x7d: 'f32',
    0x7c: 'f64',
    0x40: 'void'
  };

  var EXPORT_KINDS = {
    0: 'func',
    1: 'table',
    2: 'mem',
    3: 'global'
  };

  var OPCODES = {
    0x00: { name: 'unreachable', imm: 'none' },
    0x01: { name: 'nop', imm: 'none' },
    0x02: { name: 'block', imm: 'blocktype' },
    0x03: { name: 'loop', imm: 'blocktype' },
    0x04: { name: 'if', imm: 'blocktype' },
    0x05: { name: 'else', imm: 'none' },
    0x0b: { name: 'end', imm: 'none' },
    0x0c: { name: 'br', imm: 'uleb' },
    0x0d: { name: 'br_if', imm: 'uleb' },
    0x0f: { name: 'return', imm: 'none' },
    0x10: { name: 'call', imm: 'uleb' },
    0x1a: { name: 'drop', imm: 'none' },
    0x20: { name: 'local.get', imm: 'uleb' },
    0x21: { name: 'local.set', imm: 'uleb' },
    0x22: { name: 'local.tee', imm: 'uleb' },
    0x23: { name: 'global.get', imm: 'uleb' },
    0x24: { name: 'global.set', imm: 'uleb' },
    0x28: { name: 'i32.load', imm: 'memarg' },
    0x36: { name: 'i32.store', imm: 'memarg' },
    0x41: { name: 'i32.const', imm: 'sleb' },
    0x42: { name: 'i64.const', imm: 'sleb' },
    0x45: { name: 'i32.eqz', imm: 'none' },
    0x46: { name: 'i32.eq', imm: 'none' },
    0x47: { name: 'i32.ne', imm: 'none' },
    0x48: { name: 'i32.lt_s', imm: 'none' },
    0x4a: { name: 'i32.gt_s', imm: 'none' },
    0x6a: { name: 'i32.add', imm: 'none' },
    0x6b: { name: 'i32.sub', imm: 'none' },
    0x6c: { name: 'i32.mul', imm: 'none' },
    0x6d: { name: 'i32.div_s', imm: 'none' },
    0x71: { name: 'i32.and', imm: 'none' },
    0x72: { name: 'i32.or', imm: 'none' },
    0x73: { name: 'i32.xor', imm: 'none' }
  };

  // Minimal valid add(i32, i32) -> i32 WASM binary
  var SAMPLE_ADD_WASM = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, // magic \0asm
    0x01, 0x00, 0x00, 0x00, // version 1
    0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f, // Type: (i32, i32) -> i32
    0x03, 0x02, 0x01, 0x00, // Function: func 0 -> type 0
    0x07, 0x07, 0x01, 0x03, 0x61, 0x64, 0x64, 0x00, 0x00, // Export: "add" -> func 0
    0x0a, 0x09, 0x01, 0x07, 0x00, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b // Code: local.get 0, local.get 1, i32.add, end
  ]);

  function decodeULEB128(bytes, offset) {
    var result = 0;
    var shift = 0;
    var pos = offset;
    while (pos < bytes.length) {
      var b = bytes[pos++];
      result += (b & 0x7f) * Math.pow(2, shift);
      if ((b & 0x80) === 0) {
        return { value: result, nextOffset: pos, byteLength: pos - offset };
      }
      shift += 7;
      if (shift > 49) throw new Error('ULEB128 overflow at offset ' + offset);
    }
    throw new Error('Truncated ULEB128 at offset ' + offset);
  }

  function decodeSLEB128(bytes, offset) {
    var result = 0;
    var shift = 0;
    var pos = offset;
    var b = 0;
    while (pos < bytes.length) {
      b = bytes[pos++];
      result |= (b & 0x7f) << shift;
      shift += 7;
      if ((b & 0x80) === 0) {
        if (shift < 32 && (b & 0x40) !== 0) {
          result |= ~0 << shift;
        }
        return { value: result, nextOffset: pos, byteLength: pos - offset };
      }
      if (shift > 35) throw new Error('SLEB128 overflow at offset ' + offset);
    }
    throw new Error('Truncated SLEB128 at offset ' + offset);
  }

  function readAscii(bytes, offset, len) {
    var chars = [];
    for (var i = 0; i < len && offset + i < bytes.length; i++) {
      chars.push(String.fromCharCode(bytes[offset + i]));
    }
    return chars.join('');
  }

  function disassembleCodeBody(bytes, start, end) {
    var pos = start;
    var instrs = [];
    while (pos < end) {
      var opOffset = pos;
      var opByte = bytes[pos++];
      var spec = OPCODES[opByte];
      if (!spec) {
        instrs.push({ offset: opOffset, mnemonic: 'op_0x' + opByte.toString(16), operand: null });
        continue;
      }
      var operand = null;
      if (spec.imm === 'uleb') {
        var u = decodeULEB128(bytes, pos);
        operand = u.value;
        pos = u.nextOffset;
      } else if (spec.imm === 'sleb') {
        var s = decodeSLEB128(bytes, pos);
        operand = s.value;
        pos = s.nextOffset;
      } else if (spec.imm === 'blocktype') {
        var bt = bytes[pos++];
        operand = VAL_TYPES[bt] || '0x' + bt.toString(16);
      } else if (spec.imm === 'memarg') {
        var align = decodeULEB128(bytes, pos);
        var memOff = decodeULEB128(bytes, align.nextOffset);
        operand = 'align=' + align.value + ' offset=' + memOff.value;
        pos = memOff.nextOffset;
      }
      instrs.push({
        offset: opOffset,
        mnemonic: spec.name,
        operand: operand
      });
    }
    return instrs;
  }

  function parseWasmModule(input) {
    var bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.length < 8) {
      throw new Error('WASM binary must be at least 8 bytes');
    }
    if (bytes[0] !== 0x00 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) {
      throw new Error('Invalid WASM magic header (expected 0x00 0x61 0x73 0x6D)');
    }
    var version =
      (bytes[4] | (bytes[5] << 8) | (bytes[6] << 16) | (bytes[7] << 24)) >>> 0;
    if (version !== 1) {
      throw new Error('Unsupported WASM version: ' + version);
    }

    var sections = [];
    var types = [];
    var imports = [];
    var functions = [];
    var memories = [];
    var exportsList = [];
    var codeBodies = [];

    var pos = 8;
    while (pos < bytes.length) {
      var secStart = pos;
      var secId = bytes[pos++];
      var lenRes = decodeULEB128(bytes, pos);
      var payloadStart = lenRes.nextOffset;
      var payloadEnd = payloadStart + lenRes.value;
      if (payloadEnd > bytes.length) {
        throw new Error('Truncated WASM section ' + secId);
      }

      sections.push({
        id: secId,
        name: SECTION_NAMES[secId] || 'Unknown(' + secId + ')',
        startOffset: secStart,
        payloadOffset: payloadStart,
        size: lenRes.value,
        endOffset: payloadEnd
      });

      var p = payloadStart;
      if (secId === 1) {
        var tCount = decodeULEB128(bytes, p);
        p = tCount.nextOffset;
        for (var t = 0; t < tCount.value; t++) {
          var form = bytes[p++];
          var pCount = decodeULEB128(bytes, p);
          p = pCount.nextOffset;
          var params = [];
          for (var pi = 0; pi < pCount.value; pi++) {
            params.push(VAL_TYPES[bytes[p++]] || 'unknown');
          }
          var rCount = decodeULEB128(bytes, p);
          p = rCount.nextOffset;
          var results = [];
          for (var ri = 0; ri < rCount.value; ri++) {
            results.push(VAL_TYPES[bytes[p++]] || 'unknown');
          }
          types.push({ form: form, params: params, results: results });
        }
      } else if (secId === 2) {
        var iCount = decodeULEB128(bytes, p);
        p = iCount.nextOffset;
        for (var ii = 0; ii < iCount.value; ii++) {
          var mLen = decodeULEB128(bytes, p);
          var modName = readAscii(bytes, mLen.nextOffset, mLen.value);
          p = mLen.nextOffset + mLen.value;
          var nLen = decodeULEB128(bytes, p);
          var fieldName = readAscii(bytes, nLen.nextOffset, nLen.value);
          p = nLen.nextOffset + nLen.value;
          var kind = bytes[p++];
          var idx = decodeULEB128(bytes, p);
          p = idx.nextOffset;
          imports.push({ module: modName, name: fieldName, kind: EXPORT_KINDS[kind] || String(kind), index: idx.value });
        }
      } else if (secId === 3) {
        var fCount = decodeULEB128(bytes, p);
        p = fCount.nextOffset;
        for (var fi = 0; fi < fCount.value; fi++) {
          var typeIdx = decodeULEB128(bytes, p);
          p = typeIdx.nextOffset;
          functions.push(typeIdx.value);
        }
      } else if (secId === 5) {
        var memCount = decodeULEB128(bytes, p);
        p = memCount.nextOffset;
        for (var mi = 0; mi < memCount.value; mi++) {
          var flags = bytes[p++];
          var minPages = decodeULEB128(bytes, p);
          p = minPages.nextOffset;
          var maxPages = null;
          if (flags & 0x01) {
            var mx = decodeULEB128(bytes, p);
            maxPages = mx.value;
            p = mx.nextOffset;
          }
          memories.push({ initial: minPages.value, maximum: maxPages });
        }
      } else if (secId === 7) {
        var eCount = decodeULEB128(bytes, p);
        p = eCount.nextOffset;
        for (var ei = 0; ei < eCount.value; ei++) {
          var enLen = decodeULEB128(bytes, p);
          var exName = readAscii(bytes, enLen.nextOffset, enLen.value);
          p = enLen.nextOffset + enLen.value;
          var exKind = bytes[p++];
          var exIdx = decodeULEB128(bytes, p);
          p = exIdx.nextOffset;
          exportsList.push({ name: exName, kind: EXPORT_KINDS[exKind] || String(exKind), index: exIdx.value });
        }
      } else if (secId === 10) {
        var cCount = decodeULEB128(bytes, p);
        p = cCount.nextOffset;
        for (var ci = 0; ci < cCount.value; ci++) {
          var bodySize = decodeULEB128(bytes, p);
          var bodyStart = bodySize.nextOffset;
          var bodyEnd = bodyStart + bodySize.value;
          var localGroupCount = decodeULEB128(bytes, bodyStart);
          var bp = localGroupCount.nextOffset;
          var locals = [];
          for (var lg = 0; lg < localGroupCount.value; lg++) {
            var lCnt = decodeULEB128(bytes, bp);
            bp = lCnt.nextOffset;
            var lType = VAL_TYPES[bytes[bp++]] || 'unknown';
            locals.push({ count: lCnt.value, type: lType });
          }
          var instrs = disassembleCodeBody(bytes, bp, bodyEnd);
          codeBodies.push({
            index: ci,
            offset: bodyStart,
            size: bodySize.value,
            locals: locals,
            instructions: instrs
          });
          p = bodyEnd;
        }
      }

      pos = payloadEnd;
    }

    return {
      version: version,
      byteLength: bytes.length,
      sections: sections,
      types: types,
      imports: imports,
      functions: functions,
      memories: memories,
      exports: exportsList,
      code: codeBodies
    };
  }

  function formatDisassemblyText(parsed) {
    var lines = ['(module ;; version ' + parsed.version + ', ' + parsed.byteLength + ' bytes)'];
    parsed.types.forEach(function (t, idx) {
      lines.push('  (type (;' + idx + ';) (func (param ' + t.params.join(' ') + ') (result ' + t.results.join(' ') + ')))');
    });
    parsed.exports.forEach(function (ex) {
      lines.push('  (export "' + ex.name + '" (' + ex.kind + ' ' + ex.index + '))');
    });
    parsed.code.forEach(function (body) {
      lines.push('  (func (;' + body.index + ';) ;; offset 0x' + body.offset.toString(16));
      body.instructions.forEach(function (ins) {
        lines.push('    ' + ins.mnemonic + (ins.operand !== null ? ' ' + ins.operand : ''));
      });
      lines.push('  )');
    });
    lines.push(')');
    return lines.join('\n');
  }

  // =========================================================================
  // Interactive Modal UI
  // =========================================================================

  var modalEl = null;

  function renderWasm(bytes) {
    if (!modalEl) return;
    var errEl = modalEl.querySelector('#wbi-error');
    var secEl = modalEl.querySelector('#wbi-sections');
    var watEl = modalEl.querySelector('#wbi-wat');
    try {
      var parsed = parseWasmModule(bytes);
      errEl.textContent = '';
      secEl.innerHTML = parsed.sections
        .map(function (s) {
          return (
            '<div class="wbi-sec-row">' +
              '<strong>' + s.name + ' (#' + s.id + ')</strong>' +
              '<span>0x' + s.startOffset.toString(16).toUpperCase() + '..0x' + s.endOffset.toString(16).toUpperCase() + ' (' + s.size + ' B)</span>' +
            '</div>'
          );
        })
        .join('');
      watEl.textContent = formatDisassemblyText(parsed);
    } catch (err) {
      errEl.textContent = err.message;
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;
    var overlay = document.createElement('div');
    overlay.id = 'wbi-modal';
    overlay.className = 'wbi-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'WebAssembly Binary Section and Opcode Disassembler');

    overlay.innerHTML =
      '<div class="wbi-dialog">' +
        '<header class="wbi-header">' +
          '<div>' +
            '<h2>WebAssembly (.wasm) Section & LEB128 Disassembler</h2>' +
            '<p class="wbi-subtitle">Offline binary parser for Type, Import, Function, Memory, Export & Code sections</p>' +
          '</div>' +
          '<button type="button" class="wbi-close-btn" id="wbi-close-btn">Close</button>' +
        '</header>' +
        '<div class="wbi-body">' +
          '<div class="wbi-toolbar">' +
            '<button type="button" class="wbi-btn" id="wbi-sample-btn">Load add(i32, i32) Sample</button>' +
            '<input type="file" id="wbi-file-input" accept=".wasm" class="wbi-file">' +
          '</div>' +
          '<div class="wbi-error" id="wbi-error"></div>' +
          '<div class="wbi-grid">' +
            '<div class="wbi-pane"><h3>Section Offset Table</h3><div id="wbi-sections"></div></div>' +
            '<div class="wbi-pane"><h3>WAT Disassembly</h3><pre id="wbi-wat" class="wbi-wat"></pre></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;

    overlay.querySelector('#wbi-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });
    overlay.querySelector('#wbi-sample-btn').addEventListener('click', function () {
      renderWasm(SAMPLE_ADD_WASM);
    });
    overlay.querySelector('#wbi-file-input').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (e) {
        renderWasm(new Uint8Array(e.target.result));
      };
      reader.readAsArrayBuffer(file);
    });

    renderWasm(SAMPLE_ADD_WASM);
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
    SAMPLE_ADD_WASM: SAMPLE_ADD_WASM,
    decodeULEB128: decodeULEB128,
    decodeSLEB128: decodeSLEB128,
    parseWasmModule: parseWasmModule,
    formatDisassemblyText: formatDisassemblyText,
    openModal: openModal,
    closeModal: closeModal
  };
});

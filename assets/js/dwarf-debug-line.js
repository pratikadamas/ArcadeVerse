/* ============================================================================
 * ArcadeVerse — Pure-JS DWARF .debug_line Opcode State-Machine Debugger
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDwarfDebugLine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function decodeULEB128(bytes, offset) {
    let result = 0;
    let shift = 0;
    let off = offset;
    while (off < bytes.length) {
      const b = bytes[off++];
      result |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    return { value: result, nextOffset: off };
  }

  function decodeSLEB128(bytes, offset) {
    let result = 0;
    let shift = 0;
    let off = offset;
    let b = 0;
    while (off < bytes.length) {
      b = bytes[off++];
      result |= (b & 0x7f) << shift;
      shift += 7;
      if ((b & 0x80) === 0) break;
    }
    if ((shift < 32) && (b & 0x40) !== 0) {
      result |= (~0 << shift);
    }
    return { value: result, nextOffset: off };
  }

  function runLineProgram(programBytes, header = {}) {
    const lineBase = header.lineBase ?? -5;
    const lineRange = header.lineRange ?? 14;
    const opcodeBase = header.opcodeBase ?? 13;
    const minInsnLen = header.minInsnLen ?? 1;

    const resetRegs = () => ({ address: 0, file: 1, line: 1, column: 0, isStmt: true, endSequence: false });
    let regs = resetRegs();
    const rows = [];
    let off = 0;

    while (off < programBytes.length) {
      const op = programBytes[off++];
      if (op === 0) {
        const lenRes = decodeULEB128(programBytes, off);
        off = lenRes.nextOffset;
        const extOp = programBytes[off++];
        if (extOp === 1) { // DW_LNE_end_sequence
          regs.endSequence = true;
          rows.push({ ...regs });
          regs = resetRegs();
        } else {
          off += Math.max(0, lenRes.value - 1);
        }
      } else if (op < opcodeBase) {
        if (op === 1) { // DW_LNS_copy
          rows.push({ ...regs });
        } else if (op === 2) { // DW_LNS_advance_pc
          const u = decodeULEB128(programBytes, off);
          off = u.nextOffset;
          regs.address += u.value * minInsnLen;
        } else if (op === 3) { // DW_LNS_advance_line
          const s = decodeSLEB128(programBytes, off);
          off = s.nextOffset;
          regs.line += s.value;
        }
      } else {
        const adj = op - opcodeBase;
        const addrInc = Math.floor(adj / lineRange) * minInsnLen;
        const lineInc = lineBase + (adj % lineRange);
        regs.address += addrInc;
        regs.line += lineInc;
        rows.push({ ...regs });
      }
    }
    return rows;
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadeDwarfDebugLine: container not found');
    el.classList.add('av-dwarf-lab');
    el.innerHTML = `<pre class="av-dwarf-output">DWARF .debug_line Opcode State-Machine Ready</pre>`;
    return { runLineProgram };
  }

  return { decodeULEB128, decodeSLEB128, runLineProgram, mount };
});

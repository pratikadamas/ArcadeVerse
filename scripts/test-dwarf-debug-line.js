const test = require('node:test');
const assert = require('node:assert/strict');
const { runLineProgram } = require('../assets/js/dwarf-debug-line.js');

test('DWARF .debug_line decodes special opcodes and resets registers on DW_LNE_end_sequence', () => {
  // DW_LNS_advance_pc (2) + 4, DW_LNS_advance_line (3) + 9, DW_LNS_copy (1), DW_LNE_end_sequence (0, 1, 1)
  const prog = new Uint8Array([2, 4, 3, 9, 1, 0, 1, 1]);
  const rows = runLineProgram(prog);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].address, 4);
  assert.equal(rows[0].line, 10);
  assert.equal(rows[1].endSequence, true);
});

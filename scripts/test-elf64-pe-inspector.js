const test = require('node:test');
const assert = require('node:assert/strict');
const Bin = require('../assets/js/elf64-pe-inspector.js');

test('ELF64 and PE header parsers decode magic, machine, and section counts', () => {
  const elf = new Uint8Array(64);
  elf.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1], 0);
  const ev = new DataView(elf.buffer);
  ev.setUint16(16, 2, true);
  ev.setUint16(18, 0x3e, true); // x86_64
  ev.setBigUint64(24, 0x401000n, true);
  ev.setUint16(60, 12, true);
  const parsedElf = Bin.parseELF64Header(elf);
  assert.equal(parsedElf.machine, 0x3e);
  assert.equal(parsedElf.entryPoint, 0x401000);
  assert.equal(parsedElf.shnum, 12);

  const pe = new Uint8Array(128);
  pe[0] = 0x4d; pe[1] = 0x5a;
  const pv = new DataView(pe.buffer);
  pv.setUint32(60, 64, true);
  pe.set([0x50, 0x45, 0, 0], 64);
  pv.setUint16(68, 0x8664, true);
  pv.setUint16(70, 5, true);
  const parsedPe = Bin.parsePEHeader(pe);
  assert.equal(parsedPe.machine, 0x8664);
  assert.equal(parsedPe.numSections, 5);
});

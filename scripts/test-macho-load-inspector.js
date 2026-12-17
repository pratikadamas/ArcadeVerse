const test = require('node:test');
const assert = require('node:assert/strict');
const { parseMachO } = require('../assets/js/macho-load-inspector.js');

test('Mach-O parser classifies magic, bounds ncmds, and extracts LC_SEGMENT_64', () => {
  const buf = new Uint8Array(64);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, 0xfeedfacf, true); // 64-bit LE
  dv.setUint32(16, 1, true); // ncmds = 1
  dv.setUint32(20, 24, true); // sizeofcmds = 24
  dv.setUint32(32, 0x19, true); // LC_SEGMENT_64
  dv.setUint32(36, 24, true); // cmdsize = 24
  buf.set([0x5f, 0x5f, 0x54, 0x45, 0x58, 0x54], 40); // __TEXT

  const res = parseMachO(buf);
  assert.equal(res.format, 'MACH_O_64');
  assert.equal(res.littleEndian, true);
  assert.equal(res.commands[0].segname, '__TEXT');

  assert.throws(() => parseMachO(new Uint8Array(32)), /Invalid Mach-O magic/);
});

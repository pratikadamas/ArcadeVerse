const test = require('node:test');
const assert = require('node:assert/strict');
const PE = require('../assets/js/pe-coff-inspector.js');

function makePE(options = {}) {
  const optionalSize = options.optionalSize || 224;
  const peOffset = 0x80;
  const sectionCount = options.sectionCount === undefined ? 2 : options.sectionCount;
  const sectionTable = peOffset + 24 + optionalSize;
  const data = new Uint8Array(Math.max(
    sectionTable + sectionCount * 40,
    0x400 + sectionCount * 0x200
  ));
  const view = new DataView(data.buffer);
  data.set([0x4d, 0x5a], 0);
  view.setUint32(0x3c, peOffset, true);
  data.set([0x50, 0x45, 0, 0], peOffset);
  view.setUint16(peOffset + 4, 0x8664, true);
  view.setUint16(peOffset + 6, sectionCount, true);
  view.setUint16(peOffset + 20, optionalSize, true);
  view.setUint16(peOffset + 22, 0x2022, true);
  const optional = peOffset + 24;
  view.setUint16(optional, options.magic || 0x20b, true);
  view.setBigUint64(optional + 24, 0x140000000n, true);
  view.setUint32(optional + 32, 0x1000, true);
  view.setUint32(optional + 36, 0x200, true);
  view.setUint32(optional + 56, 0x5000, true);
  view.setUint32(optional + 60, 0x400, true);
  view.setUint32(optional + 108, 16, true);
  view.setUint32(optional + 112, 0x1000, true);
  view.setUint32(optional + 116, 0x80, true);

  for (let i = 0; i < sectionCount; i++) {
    const offset = sectionTable + i * 40;
    data.set(Array.from(Buffer.from(i === 0 ? '.text' : '.data')), offset);
    view.setUint32(offset + 8, 0x300, true);
    view.setUint32(offset + 12, 0x1000 + i * 0x1000, true);
    view.setUint32(offset + 16, 0x200, true);
    view.setUint32(offset + 20, 0x400 + i * 0x200, true);
    view.setUint32(offset + 36, i === 0 ? 0x60000020 : 0xc0000040, true);
  }
  return data;
}

test('RVA resolution honors aligned raw offsets and rejects unbacked virtual bytes', () => {
  const parsed = PE.parsePE(makePE());
  assert.equal(parsed.format, 'PE32+');
  assert.equal(parsed.machineName, 'x64');
  assert.equal(parsed.sections.length, 2);
  assert.deepEqual(PE.resolveRva(parsed, 0x1010), { offset: 0x410, section: '.text' });
  assert.deepEqual(PE.resolveRva(parsed, 0x2000), { offset: 0x600, section: '.data' });
  assert.deepEqual(PE.resolveRva(parsed, 0x200), { offset: 0x200, section: 'Headers' });
  assert.equal(PE.resolveRva(parsed, 0x1200), null);
});

test('PE32 directory offsets and section alignment are parsed from the 32-bit layout', () => {
  const bytes = makePE({ magic: 0x10b, optionalSize: 224, sectionCount: 1 });
  const view = new DataView(bytes.buffer);
  const optional = 0x80 + 24;
  view.setUint32(optional + 28, 0x400000, true);
  view.setUint32(optional + 92, 2, true);
  view.setUint32(optional + 96, 0x1234, true);
  view.setUint32(optional + 100, 0x20, true);

  const parsed = PE.parsePE(bytes);
  assert.equal(parsed.format, 'PE32');
  assert.equal(parsed.imageBase, 0x400000n);
  assert.equal(parsed.directories.length, 2);
  assert.equal(parsed.directories[0].name, 'Export table');
  assert.equal(parsed.directories[0].virtualAddress, 0x1234);
});

test('PE32+ image base retains its full 64-bit value', () => {
  const bytes = makePE();
  const expected = 0x123456789abcdef0n;
  new DataView(bytes.buffer).setBigUint64(0x98 + 24, expected, true);
  assert.equal(PE.parsePE(bytes).imageBase, expected);
});

test('invalid signatures and truncated optional or section tables fail explicitly', () => {
  const invalidMZ = makePE();
  invalidMZ[0] = 0;
  assert.throws(() => PE.parsePE(invalidMZ), /Invalid MZ magic/);

  const invalidPE = makePE();
  invalidPE[0x80] = 0;
  assert.throws(() => PE.parsePE(invalidPE), /Invalid PE signature/);

  const truncated = makePE().subarray(0, 0xa0);
  assert.throws(() => PE.parsePE(truncated), /Truncated optional header/);

  const truncatedSections = makePE().subarray(0, 0x198 + 40);
  assert.throws(() => PE.parsePE(truncatedSections), /Truncated section table/);

  const invalidMagic = makePE();
  new DataView(invalidMagic.buffer).setUint16(0x98, 0x999, true);
  assert.throws(() => PE.parsePE(invalidMagic), /Unsupported optional header magic/);
});

test('sample builder emits a valid inspectable PE file', () => {
  const parsed = PE.parsePE(PE.makeSamplePE());
  assert.equal(parsed.format, 'PE32');
  assert.equal(parsed.sections[0].name, '.text');
  assert.deepEqual(PE.resolveRva(parsed, 0x1004), { offset: 0x204, section: '.text' });
});

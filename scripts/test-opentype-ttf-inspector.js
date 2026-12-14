const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ttf = require('../assets/js/opentype-ttf-inspector.js');

test('exact SFNT table checksum validation', () => {
  // Build synthetic 1-table SFNT binary
  const payload = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08]);
  const csum = ttf.computeSfntChecksum(payload, 0, payload.length);

  const buf = new Uint8Array(12 + 16 + payload.length);
  const view = new DataView(buf.buffer);
  view.setUint32(0, 0x00010000, false); // sfntVersion
  view.setUint16(4, 1, false); // numTables
  // Table record 'test'
  buf.set([0x74, 0x65, 0x73, 0x74], 12);
  view.setUint32(16, csum, false);
  view.setUint32(20, 28, false);
  view.setUint32(24, payload.length, false);
  buf.set(payload, 28);

  const dir = ttf.parseSfntDirectory(buf);
  assert.equal(dir.ok, true);
  assert.equal(dir.tables.length, 1);
  assert.equal(dir.tables[0].tag, 'test');
  assert.equal(dir.tables[0].checksumValid, true);
});

test('cmap Format 4 glyph-ID lookup on synthetic table', () => {
  // 2 segments: [65..67] -> idDelta = -64 (A=1, B=2, C=3), [0xFFFF..0xFFFF]
  const buf = new Uint8Array(32);
  const view = new DataView(buf.buffer);
  view.setUint16(0, 4, false); // format 4
  view.setUint16(2, 32, false); // length
  view.setUint16(6, 4, false); // segCountX2 = 2*2
  // endCode: 67, 0xFFFF
  view.setUint16(14, 67, false);
  view.setUint16(16, 0xffff, false);
  // startCode: 65, 0xFFFF (at offset 20)
  view.setUint16(20, 65, false);
  view.setUint16(22, 0xffff, false);
  // idDelta: -64, 1 (at offset 24)
  view.setInt16(24, -64, false);
  view.setInt16(26, 1, false);
  // idRangeOffset: 0, 0 (at offset 28)

  assert.equal(ttf.lookupCmapFormat4(buf, 65), 1); // 'A'
  assert.equal(ttf.lookupCmapFormat4(buf, 66), 2); // 'B'
  assert.equal(ttf.lookupCmapFormat4(buf, 67), 3); // 'C'
  assert.equal(ttf.lookupCmapFormat4(buf, 90), 0); // 'Z' missing
});

test('on-curve and off-curve glyf contour extraction', () => {
  // 1 contour, 3 points: (100, 0, on), (200, 300, off), (300, 0, on)
  const buf = new Uint8Array(26);
  const view = new DataView(buf.buffer);
  view.setInt16(0, 1, false); // numberOfContours = 1
  view.setInt16(2, 100, false); // xMin
  view.setInt16(4, 0, false);   // yMin
  view.setInt16(6, 300, false); // xMax
  view.setInt16(8, 300, false); // yMax
  view.setUint16(10, 2, false); // endPtsOfContours[0] = 2
  view.setUint16(12, 0, false); // instructionLength = 0
  // Flags: 0x03 (onCurve + xShort + xPos), 0x02 (offCurve + xShort + xPos), 0x03
  // Actually let's use simple 16-bit signed deltas: flag 0x01 (onCurve) and 0x00 (offCurve)
  buf[14] = 0x01; // pt0 onCurve
  buf[15] = 0x00; // pt1 offCurve
  buf[16] = 0x01; // pt2 onCurve
  // X deltas (int16): +100, +100, +100 -> 100, 200, 300
  view.setInt16(17, 100, false);
  view.setInt16(19, 100, false);
  view.setInt16(21, 100, false);
  // Y deltas (int16): 0, +300, -300 -> 0, 300, 0
  // Need 29 bytes total, let's resize
  const full = new Uint8Array(29);
  full.set(buf.subarray(0, 23), 0);
  const fv = new DataView(full.buffer);
  fv.setInt16(23, 0, false);
  fv.setInt16(25, 300, false);
  fv.setInt16(27, -300, false);

  const glyf = ttf.parseSimpleGlyf(full);
  assert.equal(glyf.ok, true);
  assert.equal(glyf.points.length, 3);
  assert.deepEqual(glyf.points[0], { x: 100, y: 0, onCurve: true });
  assert.deepEqual(glyf.points[1], { x: 200, y: 300, onCurve: false });
  assert.deepEqual(glyf.points[2], { x: 300, y: 0, onCurve: true });
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/opentype-ttf-inspector.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/opentype-ttf-inspector.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

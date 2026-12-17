const test = require('node:test');
const assert = require('node:assert/strict');
const { buildStoreZip, parseZip } = require('../assets/js/zip-eocd-inspector.js');

test('ZIP EOCD parser reads synthetic store-mode ZIP and detects corrupted CRC', () => {
  const zip = buildStoreZip('hello.txt', new TextEncoder().encode('ArcadeVerse'));
  const parsed = parseZip(zip);
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].name, 'hello.txt');
  assert.equal(parsed.entries[0].crcValid, true);

  // Corrupt one payload byte
  zip[30 + 9 + 2] ^= 0xff;
  const bad = parseZip(zip);
  assert.equal(bad.entries[0].crcValid, false);
});

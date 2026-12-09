const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTarArchive, verifyHeaderChecksum } = require('../assets/js/ustar-tar-inspector.js');

test('USTAR tar builder produces 512-byte aligned archive with valid magic and checksum', () => {
  const tar = buildTarArchive([{ name: 'test.txt', content: 'hello' }]);
  assert.equal(tar.length % 512, 0);
  const magic = String.fromCharCode(...tar.slice(257, 262));
  assert.equal(magic, 'ustar');
  assert.equal(verifyHeaderChecksum(tar.slice(0, 512)), true);
});

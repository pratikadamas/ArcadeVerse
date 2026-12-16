const test = require('node:test');
const assert = require('node:assert/strict');
const { decodeObjectIdTimestamp, encodeBson, decodeBson } = require('../assets/js/bson-document-inspector.js');

test('BSON encoder/decoder roundtrips core types, decodes ObjectId epoch, and rejects truncation', () => {
  const doc = { title: 'ArcadeVerse', score: 1200, active: true };
  const bin = encodeBson(doc);
  assert.deepEqual(decodeBson(bin), doc);

  const dt = decodeObjectIdTimestamp('65f1a2b30000000000000001');
  assert.equal(dt.getUTCFullYear(), 2024);

  assert.throws(() => decodeBson(bin.slice(0, 6)), /Truncated/);
});

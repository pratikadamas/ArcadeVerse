'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var mci = require('../assets/js/msgpack-cbor-inspector.js');

var FIXTURE = {
  active: true,
  empty: null,
  negFix: -12,
  negBig: -50000,
  posFix: 42,
  posBig: 100000,
  pi: 3.14159,
  title: 'ArcadeVerse',
  tags: ['retro', 'cbor', 'msgpack'],
  nested: { a: 1, b: [false, 2.5, 'ok'] }
};

test('Lossless MessagePack round-trip across ints, floats, strings, arrays, and nested maps', function () {
  var encoded = mci.encodeMsgPack(FIXTURE);
  var decoded = mci.decodeMsgPack(encoded);
  assert.deepEqual(decoded, FIXTURE);
  assert.ok(encoded.length < Buffer.byteLength(JSON.stringify(FIXTURE), 'utf8'));
});

test('Lossless CBOR (RFC 8949) round-trip across ints, floats, strings, arrays, and nested maps', function () {
  var encoded = mci.encodeCbor(FIXTURE);
  var decoded = mci.decodeCbor(encoded);
  assert.deepEqual(decoded, FIXTURE);
  assert.ok(encoded.length < Buffer.byteLength(JSON.stringify(FIXTURE), 'utf8'));
});

test('Deterministic key ordering and byte-span annotations', function () {
  var a = { z: 1, a: 2 };
  var b = { a: 2, z: 1 };
  assert.deepEqual(mci.encodeMsgPack(a), mci.encodeMsgPack(b));
  assert.deepEqual(mci.encodeCbor(a), mci.encodeCbor(b));

  var mpInsp = mci.inspectMsgPack(a);
  var cbInsp = mci.inspectCbor(a);
  assert.ok(mpInsp.spans.length >= 4);
  assert.ok(cbInsp.spans.length >= 4);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '..', 'assets', 'js', 'msgpack-cbor-inspector.js'),
    path.join(__dirname, '..', 'assets', 'css', 'msgpack-cbor-inspector.css'),
    path.join(__dirname, 'test-msgpack-cbor-inspector.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});

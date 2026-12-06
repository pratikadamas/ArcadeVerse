'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var uel = require('../assets/js/unicode-encoding-lab.js');

test('1, 2, 3, and 4-byte UTF-8 bit patterns', function () {
  // 1-byte: U+0041 ('A') -> 0x41
  var b1 = uel.encodeCodePointToUtf8(0x0041);
  assert.deepEqual(b1.bytes, [0x41]);
  assert.equal(b1.bitTemplate, '0xxxxxxx');

  // 2-byte: U+00E9 ('e-acute') -> C3 A9
  var b2 = uel.encodeCodePointToUtf8(0x00e9);
  assert.deepEqual(b2.bytes, [0xc3, 0xa9]);
  assert.equal(b2.bitTemplate, '110xxxxx 10xxxxxx');

  // 3-byte: U+4E2D -> E4 B8 AD
  var b3 = uel.encodeCodePointToUtf8(0x4e2d);
  assert.deepEqual(b3.bytes, [0xe4, 0xb8, 0xad]);
  assert.equal(b3.bitTemplate, '1110xxxx 10xxxxxx 10xxxxxx');

  // 4-byte: U+1D11E -> F0 9D 84 9E
  var b4 = uel.encodeCodePointToUtf8(0x1d11e);
  assert.deepEqual(b4.bytes, [0xf0, 0x9d, 0x84, 0x9e]);
  assert.equal(b4.bitTemplate, '11110xxx 10xxxxxx 10xxxxxx 10xxxxxx');
});

test('UTF-16 surrogate-pair round-trips', function () {
  var bmp = uel.encodeCodePointToUtf16(0x4e2d);
  assert.equal(bmp.isSurrogatePair, false);
  assert.deepEqual(bmp.units, [0x4e2d]);

  var astral = uel.encodeCodePointToUtf16(0x1d11e);
  assert.equal(astral.isSurrogatePair, true);
  assert.deepEqual(astral.units, [0xd834, 0xdd1e]);
  assert.equal(uel.decodeUtf16SurrogatePair(astral.units[0], astral.units[1]), 0x1d11e);
});

test('Overlong and invalid UTF-8 byte sequence detection', function () {
  assert.equal(uel.validateUtf8Bytes([0xc0, 0xaf]).valid, false);
  assert.equal(uel.validateUtf8Bytes([0xe0, 0x80, 0xaf]).valid, false);
  assert.equal(uel.validateUtf8Bytes([0xed, 0xa0, 0x80]).valid, false);
  assert.equal(uel.validateUtf8Bytes([0x80]).valid, false);
  assert.equal(uel.validateUtf8Bytes([0xe2, 0x82]).valid, false);
  assert.equal(uel.validateUtf8Bytes([0x41, 0xc3, 0xa9]).valid, true);
});

test('JS .length vs codepoint count vs Intl.Segmenter grapheme clusters', function () {
  // 'e' + combining acute (U+0301) + musical G-clef (U+1D11E, 2 UTF-16 units)
  var sample = 'e\u0301\u{1D11E}';
  var analysis = uel.analyzeTextEncoding(sample);
  assert.equal(analysis.utf16Length, 4);
  assert.equal(analysis.codePointCount, 3);
  assert.equal(analysis.graphemeCount, 2);
  assert.equal(analysis.utf8ByteLength, 7);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '..', 'assets', 'js', 'unicode-encoding-lab.js'),
    path.join(__dirname, '..', 'assets', 'css', 'unicode-encoding-lab.css'),
    path.join(__dirname, 'test-unicode-encoding-lab.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});

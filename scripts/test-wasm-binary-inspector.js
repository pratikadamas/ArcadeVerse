'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var wbi = require('../assets/js/wasm-binary-inspector.js');

test('LEB128 unsigned and signed varint decoding', function () {
  // 624485 -> 0xE5 0x8E 0x26
  var u = wbi.decodeULEB128(new Uint8Array([0xe5, 0x8e, 0x26]), 0);
  assert.equal(u.value, 624485);
  assert.equal(u.nextOffset, 3);

  // -123456 -> 0xC0 0xBB 0x78
  var s = wbi.decodeSLEB128(new Uint8Array([0xc0, 0xbb, 0x78]), 0);
  assert.equal(s.value, -123456);
  assert.equal(s.nextOffset, 3);

  // Small negative -1 -> 0x7F
  assert.equal(wbi.decodeSLEB128(new Uint8Array([0x7f]), 0).value, -1);
});

test('Parses minimal add(i32, i32) WASM module with Type, Function, Export, and Code sections', function () {
  var parsed = wbi.parseWasmModule(wbi.SAMPLE_ADD_WASM);
  assert.equal(parsed.version, 1);
  assert.deepEqual(
    parsed.sections.map(function (s) { return s.name; }),
    ['Type', 'Function', 'Export', 'Code']
  );
  assert.deepEqual(parsed.types[0].params, ['i32', 'i32']);
  assert.deepEqual(parsed.types[0].results, ['i32']);
  assert.deepEqual(parsed.exports[0], { name: 'add', kind: 'func', index: 0 });
  assert.deepEqual(
    parsed.code[0].instructions.map(function (ins) {
      return ins.mnemonic + (ins.operand !== null ? ' ' + ins.operand : '');
    }),
    ['local.get 0', 'local.get 1', 'i32.add', 'end']
  );

  var wat = wbi.formatDisassemblyText(parsed);
  assert.ok(wat.indexOf('i32.add') !== -1);
  assert.ok(wat.indexOf('(export "add"') !== -1);
});

test('Rejects invalid WASM magic header', function () {
  assert.throws(function () {
    wbi.parseWasmModule(new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0x01, 0x00, 0x00, 0x00]));
  }, /magic/i);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '..', 'assets', 'js', 'wasm-binary-inspector.js'),
    path.join(__dirname, '..', 'assets', 'css', 'wasm-binary-inspector.css'),
    path.join(__dirname, 'test-wasm-binary-inspector.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});

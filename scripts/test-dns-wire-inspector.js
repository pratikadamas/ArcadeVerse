'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var dns = require('../assets/js/dns-wire-inspector.js');

test('QNAME length-prefixed label encoding', function () {
  var encoded = dns.encodeQName('arcade.example.com');
  assert.equal(encoded[0], 6);
  assert.equal(String.fromCharCode.apply(null, encoded.slice(1, 7)), 'arcade');
  assert.equal(encoded[7], 7);
  assert.equal(String.fromCharCode.apply(null, encoded.slice(8, 15)), 'example');
  assert.equal(encoded[15], 3);
  assert.equal(String.fromCharCode.apply(null, encoded.slice(16, 19)), 'com');
  assert.equal(encoded[19], 0);
});

test('0xC0 pointer decompression and A/AAAA/CNAME/MX/TXT round-trip', function () {
  var cases = [
    { qtype: 'A', rdata: '93.184.216.34', expected: '93.184.216.34' },
    { qtype: 'AAAA', rdata: '2001:db8::1', expected: '2001:db8:0:0:0:0:0:1' },
    { qtype: 'CNAME', rdata: 'edge.example.net', expected: 'edge.example.net' },
    { qtype: 'MX', rdata: 'mail.example.com', expected: '10 mail.example.com' },
    { qtype: 'TXT', rdata: 'v=spf1 -all', expected: 'v=spf1 -all' }
  ];

  for (var i = 0; i < cases.length; i++) {
    var pkt = dns.buildDnsPacket({
      id: 0x1234,
      domain: 'arcade.example.com',
      qtype: cases[i].qtype,
      rdata: cases[i].rdata,
      compress: true,
      isResponse: true
    });
    var parsed = dns.parseDnsPacket(pkt);
    assert.equal(parsed.header.id, 0x1234);
    assert.equal(parsed.questions[0].name, 'arcade.example.com');
    assert.equal(parsed.answers[0].name, 'arcade.example.com');
    assert.equal(parsed.answers[0].rdata, cases[i].expected);
    assert.ok(parsed.answers[0].pointersUsed.length > 0, 'Expected 0xC0 pointer in answer');
    assert.ok(parsed.spans.some(function (s) { return s.kind === 'pointer'; }));
  }
});

test('0xC0 pointer-loop rejection prevents infinite recursion', function () {
  // Self-loop at offset 12: 0xC0 0x0C
  var selfLoop = new Uint8Array([
    0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0xc0, 0x0c, 0x00, 0x01, 0x00, 0x01
  ]);
  assert.throws(function () {
    dns.parseDnsPacket(selfLoop);
  }, /loop/i);

  // Two-hop cycle: offset 12 -> 14, offset 14 -> 12
  var twoHopLoop = new Uint8Array([
    0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0xc0, 0x0e, 0xc0, 0x0c, 0x00, 0x01, 0x00, 0x01
  ]);
  assert.throws(function () {
    dns.parseDnsPacket(twoHopLoop);
  }, /loop/i);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '..', 'assets', 'js', 'dns-wire-inspector.js'),
    path.join(__dirname, '..', 'assets', 'css', 'dns-wire-inspector.css'),
    path.join(__dirname, 'test-dns-wire-inspector.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});

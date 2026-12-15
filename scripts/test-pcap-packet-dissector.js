const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const pcap = require('../assets/js/pcap-packet-dissector.js');

test('accurate IPv4 header checksum pass and fail detection', () => {
  const pkt = pcap.createSamplePacket();
  const validRes = pcap.dissectEthernetIpv4Tcp(pkt);
  assert.equal(validRes.ok, true);
  assert.equal(validRes.ipv4.checksumValid, true);

  // Corrupt one byte in IPv4 source IP
  const badPkt = new Uint8Array(pkt);
  badPkt[26] ^= 0xff;
  const badRes = pcap.dissectEthernetIpv4Tcp(badPkt);
  assert.equal(badRes.ok, true);
  assert.equal(badRes.ipv4.checksumValid, false);
});

test('TCP bitflag unpacking (SYN, ACK, FIN, RST)', () => {
  const flagsSynAck = pcap.unpackTcpFlags(0x12);
  assert.equal(flagsSynAck.SYN, true);
  assert.equal(flagsSynAck.ACK, true);
  assert.equal(flagsSynAck.FIN, false);
  assert.equal(flagsSynAck.RST, false);

  const flagsFinRst = pcap.unpackTcpFlags(0x05);
  assert.equal(flagsFinRst.FIN, true);
  assert.equal(flagsFinRst.RST, true);
  assert.equal(flagsFinRst.SYN, false);
});

test('truncated-packet error safety', () => {
  const shortEth = pcap.dissectEthernetIpv4Tcp(new Uint8Array(8));
  assert.equal(shortEth.ok, false);

  const shortIp = pcap.dissectEthernetIpv4Tcp(pcap.createSamplePacket().subarray(0, 20));
  assert.equal(shortIp.ok, false);

  const shortGlobal = pcap.parsePcapGlobalHeader(new Uint8Array(10));
  assert.equal(shortGlobal.ok, false);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/pcap-packet-dissector.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/pcap-packet-dissector.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const ASN1 = require('../assets/js/asn1-der-inspector.js');

test('ASN.1 DER decodes sha256WithRSAEncryption OID, multi-byte lengths, and rejects truncated input', () => {
  const oidBytes = new Uint8Array([0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b]);
  const node = ASN1.parseDER(oidBytes, 0);
  assert.equal(node.oid, '1.2.840.113549.1.1.11');

  const multiLen = new Uint8Array(131);
  multiLen[0] = 0x04;
  multiLen[1] = 0x81;
  multiLen[2] = 0x80; // 128 bytes
  const octet = ASN1.parseDER(multiLen, 0);
  assert.equal(octet.length, 128);

  assert.throws(() => ASN1.parseDER(new Uint8Array([0x04, 0x05, 0x01]), 0), /Truncated DER/);
});

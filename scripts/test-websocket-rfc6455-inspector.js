const test = require('node:test');
const assert = require('node:assert/strict');
const { encodeFrame, decodeFrame } = require('../assets/js/websocket-rfc6455-inspector.js');

test('RFC 6455 frame encoder/decoder handles masking, 126-byte boundary, and control-frame limits', () => {
  const maskKey = new Uint8Array([0x37, 0xfa, 0x21, 0x3d]);
  const frame = encodeFrame({ fin: true, opcode: 0x1, payload: 'Hello', maskKey });
  const dec = decodeFrame(frame);
  assert.equal(dec.fin, true);
  assert.equal(dec.opcodeName, 'TEXT');
  assert.equal(new TextDecoder().decode(dec.payload), 'Hello');

  const bigPayload = new Uint8Array(200).fill(0x41);
  const bigFrame = encodeFrame({ fin: true, opcode: 0x2, payload: bigPayload });
  assert.equal(bigFrame[1] & 0x7f, 126);
  assert.equal(decodeFrame(bigFrame).payloadLen, 200);

  assert.throws(() => encodeFrame({ opcode: 0x9, payload: new Uint8Array(126) }), /125 bytes/);
});

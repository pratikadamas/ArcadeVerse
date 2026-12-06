const test = require('node:test');
const assert = require('node:assert/strict');
const RS = require('../assets/js/reed-solomon-gf256.js');

test('Reed-Solomon GF(256) produces zero syndromes on valid codeword and non-zero on corrupted', () => {
  const cw = RS.encodeRS(new Uint8Array([10, 20, 30, 40]), 4);
  const sValid = RS.computeSyndromes(cw, 4);
  assert.deepEqual(Array.from(sValid), [0, 0, 0, 0]);

  cw[1] ^= 0x55;
  const sBad = RS.computeSyndromes(cw, 4);
  assert.ok(sBad.some((v) => v !== 0), 'Corrupted codeword must have non-zero syndrome');
});

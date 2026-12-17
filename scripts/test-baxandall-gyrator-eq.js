const test = require('node:test');
const assert = require('node:assert/strict');
const { designShelfBiquad, evalBiquadMagDb } = require('../assets/js/baxandall-gyrator-eq.js');

test('Baxandall shelf is flat 0 dB at center detent and stable', () => {
  const bq = designShelfBiquad(1000, 48000, 0, false);
  const db = evalBiquadMagDb(bq, 1000, 48000);
  assert.ok(Math.abs(db) < 1e-9);
  assert.ok(Math.abs(bq.a2) < 1);
});

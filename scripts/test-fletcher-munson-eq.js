const test = require('node:test');
const assert = require('node:assert/strict');
const FM = require('../assets/js/fletcher-munson-eq.js');

test('ISO 226 phon curves are monotonic in phon and 1 kHz reference gain is 0 dB', () => {
  assert.equal(FM.compensationGainDB(1000, 40), 0);
  assert.equal(FM.compensationGainDB(1000, 80), 0);

  const spl20 = FM.iso226SPL(100, 20);
  const spl50 = FM.iso226SPL(100, 50);
  const spl80 = FM.iso226SPL(100, 80);
  assert.ok(spl20 < spl50 && spl50 < spl80, 'SPL must increase monotonically with phon');
});

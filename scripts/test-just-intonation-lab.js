'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ratioToCents, centsDeviation, SYNTONIC_COMMA, JUST_RATIOS } = require('../assets/js/just-intonation-lab.js');

describe('Just Intonation — cents & syntonic comma', () => {
  it('computes exact 1200*log2(r) cents and syntonic comma (81/80 ~ 21.51 cents)', () => {
    assert.ok(Math.abs(ratioToCents(2) - 1200) < 1e-9);
    assert.ok(Math.abs(ratioToCents(SYNTONIC_COMMA) - 21.506289) < 1e-4);
    assert.ok(Math.abs(centsDeviation(JUST_RATIOS.majorThird, 4) - (-13.686)) < 0.01);
  });
});

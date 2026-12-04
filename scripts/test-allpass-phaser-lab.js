'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { AllPassStage } = require('../assets/js/allpass-phaser-lab.js');

describe('AllPassStage — unity magnitude & notch cancellation', () => {
  it('maintains |H(e^jw)| == 1.0 across all frequencies', () => {
    const ap = new AllPassStage(0.6);
    for (let w = 0.1; w < Math.PI; w += 0.3) {
      const resp = ap.frequencyResponse(w);
      assert.ok(Math.abs(resp.mag - 1.0) < 1e-9);
    }
  });

  it('produces notch cancellation when summed with dry signal at phase == pi', () => {
    const ap = new AllPassStage(0.0); // H(e^jw) = e^-jw, at w = pi -> H = -1
    const resp = ap.frequencyResponse(Math.PI);
    const wetPlusDry = Math.hypot(1 + resp.re, resp.im);
    assert.ok(wetPlusDry < 1e-9);
  });
});

'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { EnvelopeFollower } = require('../assets/js/envelope-autowah-lab.js');

describe('EnvelopeFollower — attack, release & gate muting', () => {
  it('rises on fast attack and decays exponentially on release', () => {
    const ef = new EnvelopeFollower(5, 50, 1000, 0.05);
    for (let i = 0; i < 20; i++) ef.processSample(1.0);
    const peak = ef.env;
    assert.ok(peak > 0.8);
    for (let i = 0; i < 60; i++) ef.processSample(0.0);
    assert.ok(ef.env < peak * 0.5);
  });

  it('mutes signal below gateThreshold', () => {
    const ef = new EnvelopeFollower(5, 50, 1000, 0.2);
    assert.strictEqual(ef.processSample(0.01), 0);
    assert.strictEqual(ef.gateOpen, false);
  });
});

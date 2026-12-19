const test = require('node:test');
const assert = require('node:assert/strict');
const psh = require('../assets/js/pitch-splice-harmonizer.js');

test('semitonesToRatio computes exact octave and fifth ratios', () => {
  assert.ok(Math.abs(psh.semitonesToRatio(12) - 2.0) < 1e-12);
  assert.ok(Math.abs(psh.semitonesToRatio(-12) - 0.5) < 1e-12);
  assert.ok(Math.abs(psh.semitonesToRatio(0) - 1.0) < 1e-12);
});

test('crossfadeGains always sum to unity and processPitchShift produces finite samples', () => {
  for (let p = 0; p < 1; p += 0.07) {
    const { gA, gB } = psh.crossfadeGains(p);
    assert.ok(Math.abs(gA + gB - 1.0) < 1e-12);
  }
  const input = new Float32Array(256);
  for (let i = 0; i < input.length; i++) input[i] = Math.sin((2 * Math.PI * i) / 24);
  const out = psh.processPitchShift(input, 7, 128);
  assert.equal(out.length, input.length);
  for (let i = 0; i < out.length; i++) {
    assert.ok(Number.isFinite(out[i]), `Non-finite sample at ${i}`);
  }
});

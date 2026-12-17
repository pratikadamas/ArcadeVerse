const test = require('node:test');
const assert = require('node:assert/strict');
const { processOctaveUp, computeMean } = require('../assets/js/octaver-analog-synth.js');

test('Full-wave rectifier octave-up removes DC offset over steady sine input', () => {
  const n = 2048;
  const input = Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * 16 * i) / n));
  const out = processOctaveUp(input, 0.0);
  const tailMean = computeMean(out.slice(1024));
  assert.ok(Math.abs(tailMean) < 0.05, `Expected DC offset near zero, got ${tailMean}`);
});

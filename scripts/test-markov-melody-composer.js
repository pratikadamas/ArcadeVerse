/**
 * Unit tests for Markov Melody Composer (scripts/test-markov-melody-composer.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const MC = require('../assets/js/markov-melody-composer.js');

test('Probability row normalization sums strictly to 1.0', (t) => {
  const rawMatrix = [
    [1, 2, 3, 4],
    [5, 5, 0, 0]
  ];

  const norm = MC.normalizeMatrix(rawMatrix);
  for (let r = 0; r < norm.length; r++) {
    const rowSum = norm[r].reduce((acc, val) => acc + val, 0);
    assert.ok(Math.abs(rowSum - 1.0) < 1e-6, `Row ${r} sum equals 1.0`);
  }
});

test('Zero-row fallback recovery provides uniform distribution', (t) => {
  const zeroMatrix = [
    [0, 0, 0, 0]
  ];

  const norm = MC.normalizeMatrix(zeroMatrix);
  norm[0].forEach(val => {
    assert.strictEqual(val, 0.25, 'Zero row yields uniform distribution 1/N');
  });
});

test('Cumulative distribution sampling returns valid states', (t) => {
  const matrix = [
    [0.7, 0.3], // From state 0: 70% to 0, 30% to 1
    [0.1, 0.9]  // From state 1: 10% to 0, 90% to 1
  ];

  // At rand = 0.2 (<= 0.7), next is 0
  assert.strictEqual(MC.sampleNextState(matrix, 0, 0.2), 0);
  // At rand = 0.85 (> 0.7), next is 1
  assert.strictEqual(MC.sampleNextState(matrix, 0, 0.85), 1);
});

test('Midi to frequency mathematical accuracy', (t) => {
  assert.ok(Math.abs(MC.midiToFreq(69) - 440.0) < 1e-4, 'A4 (MIDI 69) is 440 Hz');
  assert.ok(Math.abs(MC.midiToFreq(60) - 261.63) < 0.1, 'Middle C (MIDI 60) is ~261.63 Hz');
});

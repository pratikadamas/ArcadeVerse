const test = require('node:test');
const assert = require('node:assert/strict');
const { interpolateFormants, synthesizeChoirNote } = require('../assets/js/formant-choir-synth.js');

test('formant choir synth morphs vowel formants and produces audio', () => {
  const f = interpolateFormants('A', 'I', 0.5);
  assert.equal(f.length, 3);
  assert.equal(f[0], 500);

  const res = synthesizeChoirNote(220, { vowelA: 'A', vowelB: 'O', morph: 0.3, durationSec: 0.2 });
  assert.equal(res.output.length, 8820);
  let peak = 0;
  for (let i = 0; i < res.output.length; i++) peak = Math.max(peak, Math.abs(res.output[i]));
  assert.ok(peak > 0.01);
});

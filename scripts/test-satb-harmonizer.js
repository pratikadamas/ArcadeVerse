/**
 * test-satb-harmonizer.js
 * Unit tests for Algorithmic Four-Voice Counterpoint & SATB Chord Progression Harmonizer.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  SATBHarmonizer,
  voiceLeadProgression,
  checkParallelIntervals,
  calculateTransitionCost,
  VOICE_RANGES,
  PRESETS
} = require('../assets/js/satb-harmonizer.js');

test('Parallel 5th and Parallel Octave detector accuracy', () => {
  // Case 1: Parallel fifth between Bass and Tenor (e.g. C2-G2 moving in parallel to D2-A2)
  const v1 = { bass: 36, tenor: 43, alto: 60, soprano: 64 }; // diff T-B = 7 (P5)
  const v2 = { bass: 38, tenor: 45, alto: 62, soprano: 65 }; // diff T-B = 7 (P5), both moved up by 2

  const errorsP5 = checkParallelIntervals(v1, v2);
  assert.ok(errorsP5.some(e => e.type === 'parallel_fifth' && e.voices.includes('bass') && e.voices.includes('tenor')));

  // Case 2: Parallel octave between Bass and Soprano (e.g. C2-C4 moving in parallel to F2-F4)
  const v3 = { bass: 36, tenor: 48, alto: 55, soprano: 60 }; // diff S-B = 24 (0 mod 12)
  const v4 = { bass: 41, tenor: 48, alto: 57, soprano: 65 }; // diff S-B = 24 (0 mod 12), both moved up

  const errorsP8 = checkParallelIntervals(v3, v4);
  assert.ok(errorsP8.some(e => e.type === 'parallel_octave' && e.voices.includes('bass') && e.voices.includes('soprano')));

  // Case 3: Contrary motion / oblique motion (clean classical voice leading)
  // Bass moves down C to G, soprano moves up E to G
  const vClean1 = { bass: 48, tenor: 55, alto: 60, soprano: 64 };
  const vClean2 = { bass: 43, tenor: 55, alto: 59, soprano: 67 };
  const cleanErrs = checkParallelIntervals(vClean1, vClean2);
  assert.strictEqual(cleanErrs.length, 0, 'Clean contrary motion should produce zero parallel interval errors');
});

test('SATB voice range containment: B <= T <= A <= S', () => {
  const solver = new SATBHarmonizer({ key: 'C', isMinor: false, chords: ['I', 'IV', 'V', 'I'] });
  const voicings = solver.solve();

  assert.strictEqual(voicings.length, 4);

  for (let i = 0; i < voicings.length; i++) {
    const v = voicings[i];
    // Vertical order check
    assert.ok(v.bass <= v.tenor, `Step ${i}: Bass (${v.bass}) must be <= Tenor (${v.tenor})`);
    assert.ok(v.tenor <= v.alto, `Step ${i}: Tenor (${v.tenor}) must be <= Alto (${v.alto})`);
    assert.ok(v.alto <= v.soprano, `Step ${i}: Alto (${v.alto}) must be <= Soprano (${v.soprano})`);

    // Range checks
    assert.ok(v.bass >= VOICE_RANGES.bass.min && v.bass <= VOICE_RANGES.bass.max);
    assert.ok(v.tenor >= VOICE_RANGES.tenor.min && v.tenor <= VOICE_RANGES.tenor.max);
    assert.ok(v.alto >= VOICE_RANGES.alto.min && v.alto <= VOICE_RANGES.alto.max);
    assert.ok(v.soprano >= VOICE_RANGES.soprano.min && v.soprano <= VOICE_RANGES.soprano.max);
  }
});

test('Smooth voice leading generation with zero parallel fifths/octaves on standard progression', () => {
  const progression = ['I', 'vi', 'IV', 'V', 'I'];
  const voicings = voiceLeadProgression(progression, 'C', false);
  assert.strictEqual(voicings.length, progression.length);

  for (let i = 0; i < voicings.length - 1; i++) {
    const v1 = voicings[i];
    const v2 = voicings[i + 1];
    const errs = checkParallelIntervals(v1, v2);
    assert.strictEqual(errs.length, 0, `Progression step ${progression[i]} -> ${progression[i + 1]} must have 0 parallel fifths/octaves`);
  }
});

test('Presets and harmonizer audit reporting', () => {
  const harmonizer = new SATBHarmonizer();
  harmonizer.setProgression(PRESETS.pachelbel.chords, PRESETS.pachelbel.key, PRESETS.pachelbel.isMinor);

  assert.strictEqual(harmonizer.voicings.length, PRESETS.pachelbel.chords.length);
  const audit = harmonizer.auditProgression();
  assert.strictEqual(audit.length, PRESETS.pachelbel.chords.length - 1);

  // All audit steps should pass
  for (const item of audit) {
    assert.strictEqual(item.passed, true);
    assert.strictEqual(item.errors.length, 0);
  }
});

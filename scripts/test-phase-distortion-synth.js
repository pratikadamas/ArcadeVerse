/**
 * test-phase-distortion-synth.js
 * Unit tests for Casio CZ-Style Phase-Distortion & Ring-Modulator Synth Workstation.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  PhaseDistortionSynth,
  warpPhase,
  evaluatePDSample,
  evaluateEnvelope,
  ringModulate,
  PRESETS
} = require('../assets/js/phase-distortion-synth.js');

test('Phase-warping monotonicity in [0, 1] -> [0, 1]', () => {
  const modes = ['saw', 'square', 'pulse'];
  const dcwValues = [0.0, 0.25, 0.5, 0.75, 1.0];

  for (const mode of modes) {
    for (const dcw of dcwValues) {
      let prevOut = -0.0001;
      for (let step = 0; step <= 100; step++) {
        const phi = step / 100;
        const warped = warpPhase(phi, mode, dcw);
        assert.ok(warped >= 0.0 && warped <= 1.0, `Mode ${mode} warped phase ${warped} must be within [0, 1]`);
        assert.ok(warped >= prevOut, `Mode ${mode} DCW ${dcw} must be monotonically non-decreasing`);
        prevOut = warped;
      }
    }
  }
});

test('Cosine symmetry at DCW = 0 (pure cosine wave)', () => {
  const modes = ['saw', 'square', 'pulse', 'double_sine', 'resonant_window'];
  for (const mode of modes) {
    for (let step = 0; step <= 20; step++) {
      const phi = step / 20;
      const warped = warpPhase(phi, mode, 0);
      assert.ok(Math.abs(warped - phi) < 0.0001, `At DCW=0, mode ${mode} warped phase must equal input phase`);
      
      const sample = evaluatePDSample(phi, mode, 0);
      const expected = -Math.cos(2 * Math.PI * phi);
      // For standard modes (saw, square, pulse), matches pure -cos
      if (mode !== 'resonant_window') {
        assert.ok(Math.abs(sample - expected) < 0.0001, `At DCW=0, mode ${mode} sample must be pure -cos`);
      }
    }
  }
});

test('Multi-stage Breakpoint Envelope Generator interpolation', () => {
  const stages = [
    { time: 0.0, level: 0.0 },
    { time: 0.1, level: 1.0 },
    { time: 0.4, level: 0.5 },
    { time: 1.0, level: 0.0 }
  ];

  // At endpoints
  assert.strictEqual(evaluateEnvelope(stages, 0.0), 0.0);
  assert.strictEqual(evaluateEnvelope(stages, 0.1), 1.0);
  assert.strictEqual(evaluateEnvelope(stages, 0.4), 0.5);
  assert.strictEqual(evaluateEnvelope(stages, 1.0), 0.0);

  // Midpoints
  assert.ok(Math.abs(evaluateEnvelope(stages, 0.05) - 0.5) < 0.0001); // halfway between 0 and 1
  assert.ok(Math.abs(evaluateEnvelope(stages, 0.25) - 0.75) < 0.0001); // halfway between 1.0 and 0.5
  assert.ok(Math.abs(evaluateEnvelope(stages, 0.7) - 0.25) < 0.0001); // halfway between 0.5 and 0.0

  // Outside bounds
  assert.strictEqual(evaluateEnvelope(stages, -1.0), 0.0);
  assert.strictEqual(evaluateEnvelope(stages, 2.0), 0.0);
});

test('Ring modulation product bounds strictly within [-1, 1]', () => {
  const testPairs = [
    [-1, -1], [-1, 1], [1, 1], [0, 0.5], [0.8, -0.9], [1.2, -1.5]
  ];
  for (const [s1, s2] of testPairs) {
    const out = ringModulate(s1, s2);
    assert.ok(out >= -1.0 && out <= 1.0, `Ring modulation output ${out} must be clamped to [-1, 1]`);
  }
});

test('Factory presets and PCM note synthesis', () => {
  const synth = new PhaseDistortionSynth();
  assert.ok(PRESETS.cz_brass);
  assert.ok(PRESETS.resonant_bass);
  assert.ok(PRESETS.metallic_bell);
  assert.ok(PRESETS.cyber_pad);

  synth.loadPreset('metallic_bell');
  assert.strictEqual(synth.ringMod, true);
  assert.strictEqual(synth.v1Mode, 'double_sine');

  // Synthesize note A4 (69)
  const pcm = synth.synthesizeNotePcm(69, 0.2, 44100);
  assert.strictEqual(pcm.length, Math.floor(44100 * 0.2));

  let maxVal = 0;
  for (let i = 0; i < pcm.length; i++) {
    const abs = Math.abs(pcm[i]);
    if (abs > maxVal) maxVal = abs;
  }
  assert.ok(maxVal > 0.05, 'Synthesized note should produce audible non-zero signal');
  assert.ok(maxVal <= 1.0, 'Synthesized note must not clip');
});

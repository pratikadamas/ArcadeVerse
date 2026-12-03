/**
 * scripts/test-autocorrelation-tuner.js
 * Automated unit test for Autocorrelation Pitch Chromatic Tuner
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const Tuner = require('../assets/js/autocorrelation-tuner.js');

test('AutocorrelationTuner: Frequency to pitch and cents mapping', () => {
  // A4 = 440 Hz -> note A4, 0 cents
  const a4 = Tuner.frequencyToPitchDetails(440);
  assert.equal(a4.noteName, 'A4');
  assert.equal(a4.midiNote, 69);
  assert.equal(a4.cents, 0);

  // A4 + 1 Hz = 441 Hz -> slight sharp (+3.9c)
  const a4Sharp = Tuner.frequencyToPitchDetails(441);
  assert.equal(a4Sharp.noteName, 'A4');
  assert.ok(a4Sharp.cents > 0);

  // C4 = 261.63 Hz
  const c4 = Tuner.frequencyToPitchDetails(261.63);
  assert.equal(c4.noteName, 'C4');
  assert.equal(c4.midiNote, 60);
  assert.ok(Math.abs(c4.cents) <= 1);
});

test('AutocorrelationTuner: Pitch detection on pure synthetic sine buffers', () => {
  const sampleRate = 44100;
  const numSamples = 2048;

  function generateSine(freq) {
    const buf = new Float32Array(numSamples);
    for (let i = 0; i < numSamples; i++) {
      buf[i] = Math.sin(2 * Math.PI * freq * (i / sampleRate));
    }
    return buf;
  }

  // 1. Detect A4 (440 Hz)
  const a4Buf = generateSine(440);
  const detectedA4 = Tuner.detectPitch(a4Buf, sampleRate);
  assert.ok(Math.abs(detectedA4 - 440) < 1.0, `Detected A4 ${detectedA4} should match 440Hz`);

  // 2. Detect C4 (261.63 Hz)
  const c4Buf = generateSine(261.63);
  const detectedC4 = Tuner.detectPitch(c4Buf, sampleRate);
  assert.ok(Math.abs(detectedC4 - 261.63) < 1.0, `Detected C4 ${detectedC4} should match 261.63Hz`);

  // 3. Detect E4 (329.63 Hz)
  const e4Buf = generateSine(329.63);
  const detectedE4 = Tuner.detectPitch(e4Buf, sampleRate);
  assert.ok(Math.abs(detectedE4 - 329.63) < 1.0, `Detected E4 ${detectedE4} should match 329.63Hz`);
});

test('AutocorrelationTuner: Silence gate rejection', () => {
  const silentBuf = new Float32Array(2048); // all zeros
  const detected = Tuner.detectPitch(silentBuf, 44100);
  assert.equal(detected, -1, 'Silent buffer must be rejected by RMS gate');
});

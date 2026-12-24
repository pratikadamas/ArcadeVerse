'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  VOWEL_PRESETS,
  createResonator,
  createAntiResonator,
  synthesizeVowel,
  computeMagnitudeSpectrum,
  findSpectralPeaks
} = require('../assets/js/klatt-formant-synth.js');

test('Synthesized /a/, /i/, /u/ vowels exhibit spectral peaks near target F1 and F2', () => {
  const sr = 16000;
  for (const key of ['a', 'i', 'u']) {
    const preset = VOWEL_PRESETS[key];
    const samples = synthesizeVowel(key, 0.25, sr, 120);
    assert.equal(samples.length, 4000);

    const spec = computeMagnitudeSpectrum(samples, sr, 1024);
    const peaks = findSpectralPeaks(spec, 200, 2600, 8);
    assert.ok(peaks.length >= 2);

    const f1Target = preset.formants[0].freq;
    const f2Target = preset.formants[1].freq;
    const hasF1 = peaks.some((p) => Math.abs(p.freq - f1Target) < 160);
    const hasF2 = peaks.some((p) => Math.abs(p.freq - f2Target) < 200);
    assert.equal(hasF1, true, `Missing F1 peak near ${f1Target}Hz for /${key}/`);
    assert.equal(hasF2, true, `Missing F2 peak near ${f2Target}Hz for /${key}/`);
  }
});

test('Anti-resonator attenuates target notch frequency', () => {
  const sr = 16000;
  const anti = createAntiResonator(1000, 80, sr);
  let energy = 0;
  for (let i = 0; i < 400; i++) {
    const x = Math.sin((2 * Math.PI * 1000 * i) / sr);
    const y = anti(x);
    if (i > 200) energy += y * y;
  }
  assert.ok(energy < 5, `Expected notch attenuation, got energy=${energy}`);
});

test('Invalid resonator and preset inputs throw descriptive errors', () => {
  assert.throws(() => createResonator(0, 80, 16000));
  assert.throws(() => createAntiResonator(500, -10, 16000));
  assert.throws(() => synthesizeVowel('unknown_vowel', 0.2, 16000));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/klatt-formant-synth.js'),
    path.join(__dirname, '../assets/css/klatt-formant-synth.css'),
    path.join(__dirname, 'test-klatt-formant-synth.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

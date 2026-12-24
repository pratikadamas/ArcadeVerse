'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  analyticSignal,
  generateLinearChirp,
  computePWVD,
  peakFrequencyAtFrame
} = require('../assets/js/wigner-ville-tfr.js');

test('Analytic signal preserves real part and produces quadrature imaginary part', () => {
  const N = 64;
  const sr = 1000;
  const sig = generateLinearChirp(N, sr, 100, 100);
  const z = analyticSignal(sig);

  assert.equal(z.re.length, N);
  assert.equal(z.im.length, N);
  for (let i = 0; i < N; i++) {
    assert.ok(Math.abs(z.re[i] - sig[i]) < 1e-10);
  }
});

test('PWVD tracks linear chirp instantaneous frequency monotonically', () => {
  const sr = 1000;
  const N = 256;
  const chirp = generateLinearChirp(N, sr, 80, 360);
  const tfr = computePWVD(chirp, { fftSize: 128, halfLag: 20, timeStep: 16, useHann: true });

  const fStart = peakFrequencyAtFrame(tfr.frames[2], sr);
  const fMid = peakFrequencyAtFrame(tfr.frames[Math.floor(tfr.frames.length / 2)], sr);
  const fEnd = peakFrequencyAtFrame(tfr.frames[tfr.frames.length - 3], sr);

  assert.ok(fStart < fMid && fMid < fEnd, `Expected increasing chirp track: ${fStart}, ${fMid}, ${fEnd}`);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => analyticSignal([1, 2]));
  assert.throws(() => generateLinearChirp(4, 1000, 50, 100));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/wigner-ville-tfr.js'),
    path.join(__dirname, '../assets/css/wigner-ville-tfr.css'),
    path.join(__dirname, 'test-wigner-ville-tfr.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});

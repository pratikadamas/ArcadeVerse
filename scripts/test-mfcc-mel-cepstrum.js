const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mfc = require('../assets/js/mfcc-mel-cepstrum.js');

test('strict triangular filter overlap weights', () => {
  const filters = mfc.buildMelFilterbank(26, 512, 44100, 80, 22050);
  assert.equal(filters.length, 26);
  for (let m = 0; m < filters.length; m++) {
    let maxW = 0;
    for (let k = 0; k < filters[m].length; k++) {
      assert.ok(filters[m][k] >= 0 && filters[m][k] <= 1.00001);
      if (filters[m][k] > maxW) maxW = filters[m][k];
    }
    assert.ok(maxW > 0.99, `filter ${m} must peak at 1.0`);
  }
});

test('exact DCT-II energy conservation (Parseval)', () => {
  const vec = [1.2, -0.5, 2.3, 0.8, -1.1, 0.4, 1.9, -0.7];
  const coeffs = mfc.dctII(vec, vec.length);
  const eIn = vec.reduce((acc, v) => acc + v * v, 0);
  const eOut = Array.from(coeffs).reduce((acc, v) => acc + v * v, 0);
  assert.ok(Math.abs(eIn - eOut) < 1e-9, `expected ${eIn} === ${eOut}`);
});

test('monotonic Hz-to-Mel bijection', () => {
  const freqs = [0, 100, 440, 1000, 4000, 16000];
  let prevMel = -1;
  for (const f of freqs) {
    const mel = mfc.hzToMel(f);
    assert.ok(mel > prevMel, 'Hz-to-Mel must be strictly increasing');
    prevMel = mel;
    const back = mfc.melToHz(mel);
    assert.ok(Math.abs(back - f) < 1e-6, `expected roundtrip ${f}, got ${back}`);
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/mfcc-mel-cepstrum.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/mfcc-mel-cepstrum.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

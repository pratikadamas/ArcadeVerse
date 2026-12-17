const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wtm = require('../assets/js/wavetable-morph-2d.js');

test('bilinear frame interpolation exactness', () => {
  const grid = wtm.createWavetableGrid(2, 2, 128, 12);
  const phase = 0.25;

  const c00 = wtm.sampleBilinearWavetable(grid, 0, 0, phase);
  const c10 = wtm.sampleBilinearWavetable(grid, 1, 0, phase);
  const c01 = wtm.sampleBilinearWavetable(grid, 0, 1, phase);
  const c11 = wtm.sampleBilinearWavetable(grid, 1, 1, phase);
  const mid = wtm.sampleBilinearWavetable(grid, 0.5, 0.5, phase);

  const expectedMid = 0.25 * (c00 + c10 + c01 + c11);
  assert.ok(Math.abs(mid - expectedMid) < 1e-6, `expected ${expectedMid}, got ${mid}`);
});

test('band-limited harmonic truncation at Nyquist and zero NaN output', () => {
  const sr = 44100;
  const highFreq = 8000;
  const maxH = wtm.computeNyquistMaxHarmonic(highFreq, sr);
  assert.ok(maxH <= Math.floor((sr * 0.5) / highFreq));

  const res = wtm.renderWavetableSynth(highFreq, 2048, sr, { morphX: 0.7, morphY: 0.3 });
  assert.equal(res.maxHarmonic, maxH);
  for (let i = 0; i < res.samples.length; i++) {
    assert.ok(Number.isFinite(res.samples[i]), `sample ${i} must be finite`);
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/wavetable-morph-2d.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/wavetable-morph-2d.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

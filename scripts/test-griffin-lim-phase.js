const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const glp = require('../assets/js/griffin-lim-phase.js');

test('monotonic spectrogram consistency error decrease across Griffin-Lim iterations', () => {
  const N = 32;
  const hop = 16;
  const sig = new Float64Array(128);
  for (let i = 0; i < sig.length; i++) {
    sig[i] = Math.sin(2 * Math.PI * 3 * (i / N)) + 0.5 * Math.cos(2 * Math.PI * 5 * (i / N));
  }

  const targetMags = glp.stft(sig, N, hop).map((f) => f.mag);
  const res = glp.griffinLim(targetMags, N, hop, 10, sig.length);

  assert.equal(res.errors.length, 10);
  assert.ok(res.errors[res.errors.length - 1] < res.errors[0],
    `expected error decrease: ${res.errors[0]} -> ${res.errors[res.errors.length - 1]}`);

  for (let i = 1; i < res.errors.length; i++) {
    assert.ok(res.errors[i] <= res.errors[i - 1] + 1e-6,
      `iteration ${i} error ${res.errors[i]} > ${res.errors[i - 1]}`);
  }
  for (let j = 0; j < res.signal.length; j++) {
    assert.ok(Number.isFinite(res.signal[j]));
  }
});

test('boundary and empty input guards', () => {
  const empty = glp.griffinLim([], 32, 16, 5);
  assert.equal(empty.signal.length, 0);
  assert.deepEqual(empty.errors, []);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/griffin-lim-phase.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/griffin-lim-phase.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});

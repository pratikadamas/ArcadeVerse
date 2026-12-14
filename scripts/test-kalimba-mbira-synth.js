const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const kms = require('../assets/js/kalimba-mbira-synth.js');

test('exact cantilever modal frequency ratios [1, 6.267, 17.55, 34.39]', () => {
  const f0 = 200;
  const freqs = kms.computeModalFrequencies(f0);
  const expected = [200, 200 * 6.267, 200 * 17.55, 200 * 34.39];
  assert.equal(freqs.length, 4);
  for (let i = 0; i < 4; i++) {
    assert.ok(Math.abs(freqs[i] - expected[i]) < 1e-6);
  }
});

test('bounded per-mode Q damping', () => {
  assert.equal(kms.clampModeQ(-10), 1);
  assert.equal(kms.clampModeQ(9999), 250);
  assert.equal(kms.clampModeQ(60), 60);
});

test('click-free tine pluck triggering starts at zero and stays finite', () => {
  const sr = 44100;
  const out = kms.renderKalimbaTine(261.63, 4096, sr, { q: 55, gourdCoupling: 0.45, sizzle: 0.2 });
  assert.equal(out[0], 0, 'first sample must be 0 for click-free attack');
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    assert.ok(Number.isFinite(out[i]), 'sample must be finite');
    peak = Math.max(peak, Math.abs(out[i]));
  }
  assert.ok(peak > 0.05 && peak <= 1.0, `expected bounded peak, got ${peak}`);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/kalimba-mbira-synth.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/kalimba-mbira-synth.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

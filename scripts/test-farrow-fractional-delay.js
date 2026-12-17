const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ffd = require('../assets/js/farrow-fractional-delay.js');

test('exact unity DC sum across arbitrary mu in [0, 1)', () => {
  const mus = [0, 0.125, 0.33, 0.5, 0.78, 0.99];
  for (const mu of mus) {
    const h = ffd.farrowLagrangeCoeffs(mu);
    const sum = h.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1.0) < 1e-12, `expected DC sum 1.0 for mu=${mu}, got ${sum}`);
  }
});

test('linear-ramp group-delay fractional shift check', () => {
  const line = ffd.createFarrowDelayLine(64);
  for (let n = 0; n < 30; n++) {
    line.write(n);
  }
  const tau = 5.37;
  // Last written sample was x=29; delay of tau should yield 29 - tau
  const delayed = line.read(tau);
  const expected = 29 - tau;
  assert.ok(Math.abs(delayed - expected) < 1e-5, `expected ${expected}, got ${delayed}`);
});

test('bounded filter output on swept comb', () => {
  const sr = 44100;
  const input = new Float32Array(2048);
  for (let i = 0; i < input.length; i++) {
    input[i] = Math.sin(2 * Math.PI * 330 * (i / sr));
  }
  const out = ffd.renderFarrowSweep(input, sr, { feedback: 0.45, mix: 0.5 });
  for (let i = 0; i < out.length; i++) {
    assert.ok(Number.isFinite(out[i]) && Math.abs(out[i]) < 4.0);
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/farrow-fractional-delay.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/farrow-fractional-delay.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

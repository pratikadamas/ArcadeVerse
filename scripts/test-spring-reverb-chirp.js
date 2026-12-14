const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lab = require('../assets/js/spring-reverb-chirp.js');

test('allpass pole stability clamps |a| < 1', () => {
  assert.ok(Math.abs(lab.clampCoeff(1.5)) < 1);
  assert.ok(Math.abs(lab.clampCoeff(-1.5)) < 1);
  const ap = lab.createAllpassSection(3, -1.2);
  assert.ok(Math.abs(ap.coeff) < 1);
});

test('high-frequency group delay chirp decreases with frequency for negative dispersion', () => {
  const a = -0.72;
  const gdLow = lab.computeAllpassGroupDelay(a, 0.1);
  const gdMid = lab.computeAllpassGroupDelay(a, Math.PI * 0.5);
  const gdHigh = lab.computeAllpassGroupDelay(a, Math.PI * 0.9);
  assert.ok(gdLow > gdMid, `expected gdLow (${gdLow}) > gdMid (${gdMid})`);
  assert.ok(gdMid > gdHigh, `expected gdMid (${gdMid}) > gdHigh (${gdHigh})`);
});

test('spring reverb impulse response has finite energy decay', () => {
  const sr = 44100;
  const len = sr * 2;
  const impulse = new Float32Array(len);
  impulse[0] = 1.0;

  const out = lab.renderSpringReverb(impulse, sr, {
    dispersion: -0.72,
    feedback: 0.68,
    stages: 24,
    mix: 1.0
  });

  let earlyEnergy = 0;
  let lateEnergy = 0;
  for (let i = 0; i < len; i++) {
    assert.ok(Number.isFinite(out[i]), 'output sample must be finite');
    const e = out[i] * out[i];
    if (i < sr * 0.25) earlyEnergy += e;
    if (i >= sr * 1.5) lateEnergy += e;
  }

  assert.ok(earlyEnergy > 0, 'early energy must be positive');
  assert.ok(lateEnergy < earlyEnergy * 0.05, `expected lateEnergy (${lateEnergy}) << earlyEnergy (${earlyEnergy})`);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/spring-reverb-chirp.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/spring-reverb-chirp.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const drw = require('../assets/js/double-reed-waveguide.js');

test('reflection coefficient bounds |k| <= 1', () => {
  const cases = [
    [1, 1],
    [1, 100],
    [100, 1],
    [0, 5],
    [0, 0]
  ];
  for (const [z1, z2] of cases) {
    const k = drw.computeKellyLochbaumReflection(z1, z2);
    assert.ok(Math.abs(k) <= 1, `expected |k| <= 1 for (${z1}, ${z2}), got ${k}`);
  }
});

test('positive energy passivity under all reed stiffness inputs', () => {
  const stiffnessValues = [0.05, 0.4, 0.8, 1.5, 2.0];
  for (const stiffness of stiffnessValues) {
    const res = drw.renderDoubleReed(4096, 44100, {
      breath: 0.75,
      stiffness,
      freqHz: 220,
      registerOpen: false
    });
    let energy = 0;
    for (let i = 0; i < res.samples.length; i++) {
      assert.ok(Number.isFinite(res.samples[i]), 'sample must be finite');
      assert.ok(Math.abs(res.samples[i]) <= 5.0, 'sample must remain bounded');
      energy += res.samples[i] * res.samples[i];
    }
    assert.ok(energy > 0 && Number.isFinite(energy), `expected positive finite energy for stiffness=${stiffness}`);
  }
});

test('stable pitch register jumps when register vent opens', () => {
  const closed = drw.createConicalBore(44100, 220, false);
  const open = drw.createConicalBore(44100, 220, true);
  assert.equal(closed.effectiveFreq, 220);
  assert.equal(open.effectiveFreq, 440);
  assert.ok(open.totalSamples < closed.totalSamples);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/double-reed-waveguide.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/double-reed-waveguide.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

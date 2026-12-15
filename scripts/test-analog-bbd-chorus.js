const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const bbd = require('../assets/js/analog-bbd-chorus.js');

test('clock frequency vs bandwidth cutoff clamping', () => {
  assert.equal(bbd.clampClockHz(100), 2000);
  assert.equal(bbd.clampClockHz(999999), 200000);

  const bwLow = bbd.computeBbdBandwidth(2000);
  const bwMid = bbd.computeBbdBandwidth(20000);
  const bwHigh = bbd.computeBbdBandwidth(200000);

  assert.ok(bwLow >= 500 && bwLow <= 20000);
  assert.ok(bwMid > bwLow);
  assert.equal(bwHigh, 20000);
});

test('zero buffer overrun on extreme delay reads', () => {
  const line = bbd.createBbdLine(256);
  for (let i = 0; i < 300; i++) {
    line.write(Math.sin(i * 0.1));
  }
  const vNeg = line.readInterpolated(-50);
  const vOver = line.readInterpolated(99999);
  assert.ok(Number.isFinite(vNeg));
  assert.ok(Number.isFinite(vOver));
});

test('exact dry/wet phase invert summing', () => {
  const sr = 44100;
  const input = new Float32Array(256);
  for (let i = 0; i < input.length; i++) {
    input[i] = Math.sin(2 * Math.PI * 440 * (i / sr));
  }

  const normal = bbd.renderBbdChorus(input, sr, {
    clockHz: 64000,
    lfoDepthMs: 0,
    baseDelayMs: 2,
    wetMix: 0.5,
    clockBleed: 0,
    invertWet: false
  });

  const inverted = bbd.renderBbdChorus(input, sr, {
    clockHz: 64000,
    lfoDepthMs: 0,
    baseDelayMs: 2,
    wetMix: 0.5,
    clockBleed: 0,
    invertWet: true
  });

  for (let i = 0; i < input.length; i++) {
    const sumL = normal.left[i] + inverted.left[i];
    const sumR = normal.right[i] + inverted.right[i];
    assert.ok(Math.abs(sumL - input[i]) < 1e-5, `expected left sum (${sumL}) == dry (${input[i]})`);
    assert.ok(Math.abs(sumR - input[i]) < 1e-5, `expected right sum (${sumR}) == dry (${input[i]})`);
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/analog-bbd-chorus.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/analog-bbd-chorus.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

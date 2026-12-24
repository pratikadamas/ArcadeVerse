const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const les = require('../assets/js/lane-emden-star.js');

test('exact analytic benchmarks at polytropic indices n=0, n=1, and n=5', () => {
  const r0 = les.integrateLaneEmden(0, { dxi: 0.005 });
  assert.ok(Math.abs(r0.surfaceXi - Math.sqrt(6)) < 1e-4, `n=0 surface ${r0.surfaceXi} vs ${Math.sqrt(6)}`);

  const r1 = les.integrateLaneEmden(1, { dxi: 0.005 });
  assert.ok(Math.abs(r1.surfaceXi - Math.PI) < 1e-4, `n=1 surface ${r1.surfaceXi} vs ${Math.PI}`);
  const mid1 = r1.samples[Math.floor(r1.samples.length * 0.5)];
  assert.ok(Math.abs(mid1.theta - Math.sin(mid1.xi) / mid1.xi) < 1e-5);

  const r5 = les.integrateLaneEmden(5, { dxi: 0.01, maxXi: 10 });
  assert.equal(r5.surfaceXi, null);
  const last5 = r5.samples[r5.samples.length - 1];
  const exact5 = Math.pow(1 + (last5.xi * last5.xi) / 3, -0.5);
  assert.ok(Math.abs(last5.theta - exact5) < 1e-4);
});

test('boundary and invalid input guards', () => {
  assert.throws(() => les.integrateLaneEmden(-1), RangeError);
  assert.throws(() => les.integrateLaneEmden(NaN), RangeError);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/lane-emden-star.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/lane-emden-star.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});

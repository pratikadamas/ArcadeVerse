const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ldl = require('../assets/js/lorentz-dispersion-lab.js');

test('non-negative absorption and Kramers-Kronig dispersion consistency', () => {
  const oscs = [{ omega0: 2.0, gamma: 0.3, strength: 1.2 }];
  const epsInf = 1.5;
  const omegaGrid = [];
  const epsImagGrid = [];
  const epsRealGrid = [];

  for (let w = 0.05; w <= 14.0; w += 0.05) {
    const val = ldl.evaluateLorentzPermittivity(w, oscs, epsInf);
    assert.ok(val.epsImag >= 0, 'imaginary permittivity must be non-negative');
    omegaGrid.push(w);
    epsImagGrid.push(val.epsImag);
    epsRealGrid.push(val.epsReal);
  }

  const testIdx = 25; // w = 1.30
  const kkReal = ldl.kramersKronigRealFromImag(omegaGrid, epsImagGrid, testIdx, epsInf);
  assert.ok(Math.abs(kkReal - epsRealGrid[testIdx]) < 0.05,
    `expected KK real (${kkReal}) near analytic (${epsRealGrid[testIdx]})`);
});

test('boundary and invalid input guards', () => {
  assert.throws(() => ldl.evaluateLorentzPermittivity(-1, []), RangeError);
  assert.throws(() => ldl.evaluateLorentzPermittivity(NaN, []), RangeError);
  const empty = ldl.evaluateLorentzPermittivity(1.0, [], 1.5);
  assert.deepEqual(empty, { epsReal: 1.5, epsImag: 0 });
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/lorentz-dispersion-lab.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/lorentz-dispersion-lab.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});

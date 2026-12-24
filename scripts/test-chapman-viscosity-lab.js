const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cvl = require('../assets/js/chapman-viscosity-lab.js');

test('pressure independence of ideal gas viscosity and Eucken Prandtl scaling', () => {
  const lowP = cvl.computeGasTransport({ T: 300, P: 50000 });
  const highP = cvl.computeGasTransport({ T: 300, P: 200000 });

  assert.equal(lowP.viscosity, highP.viscosity);
  assert.ok(lowP.meanFreePath > highP.meanFreePath);
  assert.ok(Math.abs(lowP.prandtl - 2 / 3) < 1e-12);
});

test('boundary and invalid input guards', () => {
  assert.throws(() => cvl.computeGasTransport({ T: 0 }), RangeError);
  assert.throws(() => cvl.computeGasTransport({ P: -10 }), RangeError);
  assert.throws(() => cvl.computeGasTransport({ diameterM: 0 }), RangeError);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/chapman-viscosity-lab.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/chapman-viscosity-lab.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});

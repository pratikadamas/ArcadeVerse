const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const hfs = require('../../assets/standalone/js/halbach-field-solver.js');

test('one-sided Halbach flux enhancement ratio (> 2.0x)', () => {
  const magnets = hfs.createHalbachArray(8, 1.0);
  const strongSide = hfs.evaluateArrayField(0, -1.0, magnets).mag;
  const canceledSide = hfs.evaluateArrayField(0, 1.0, magnets).mag;
  const ratio = strongSide / Math.max(1e-9, canceledSide);
  assert.ok(ratio > 2.0, `expected strong/canceled ratio > 2.0, got ${ratio}`);
});

test('finite dipole singularity guard at r = 0 and eddy-brake drag', () => {
  const fZero = hfs.dipoleField2D(0, 0, 0, 0, 1, 0);
  assert.ok(Number.isFinite(fZero.bx) && Number.isFinite(fZero.by));

  const drag = hfs.computeEddyBrakeForce(10, 0.5, 1.2, 2.0);
  assert.ok(drag < 0, 'eddy brake force must oppose positive velocity');
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/halbach-field-solver.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../features/halbach-field-solver_pratikadamas/feature.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const leslie = require('../assets/js/leslie-horn-cabinet.js');

test('Leslie horn Doppler shift and AM modulation stay bounded', () => {
  const fUp = leslie.computeDopplerShift(440, 400, 0.2, Math.PI / 2);
  const fDown = leslie.computeDopplerShift(440, 400, 0.2, -Math.PI / 2);
  assert.ok(fUp > 440);
  assert.ok(fDown < 440);
  const am = leslie.computeAmplitudeMod(Math.PI, 0.8);
  assert.ok(am >= 0 && am <= 1);
});

test('leslie-horn-cabinet exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/leslie-horn-cabinet.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/leslie-horn-cabinet.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/leslie-horn-cabinet.css'), 'utf8')), false);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const ltc = require('../assets/js/ltc-arealight.js');

test('LTC polygon irradiance is non-negative and bounded', () => {
  const quad = [
    [-0.5, -0.5, 0.707],
    [0.5, -0.5, 0.707],
    [0.5, 0.5, 0.707],
    [-0.5, 0.5, 0.707]
  ];
  const irr = ltc.evaluatePolygonIrradiance(quad);
  assert.ok(irr > 0 && irr <= 1.0);
});

test('ltc-arealight exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/ltc-arealight.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/ltc-arealight.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/ltc-arealight.css'), 'utf8')), false);
});

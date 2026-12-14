const test = require('node:test');
const assert = require('node:assert/strict');
const ssss = require('../assets/js/ssss-diffusion.js');

test('SSSS separable kernel weights sum to 1.0 and are symmetric', () => {
  const k = ssss.buildSeparableKernel(4, 2.5);
  assert.equal(k.length, 9);
  const sum = k.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1.0) < 1e-9);
  assert.ok(Math.abs(k[0] - k[8]) < 1e-12);
});

test('ssss-diffusion exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/ssss-diffusion.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/ssss-diffusion.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/ssss-diffusion.css'), 'utf8')), false);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const kapitza = require('../assets/js/kapitza-pendulum.js');

test('Kapitza stability criterion and RK4 step remain finite', () => {
  assert.equal(kapitza.isInvertedStable(0.05, 100, 0.5), true);
  assert.equal(kapitza.isInvertedStable(0.01, 5, 0.5), false);
  const next = kapitza.stepRk4({ theta: Math.PI - 0.1, omega: 0, t: 0 }, 0.001, { amp: 0.05, freq: 100, length: 0.5 });
  assert.ok(Number.isFinite(next.theta) && Number.isFinite(next.omega));
});

test('kapitza-pendulum exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/kapitza-pendulum.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/kapitza-pendulum.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/kapitza-pendulum.css'), 'utf8')), false);
});

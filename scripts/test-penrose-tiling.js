const test = require('node:test');
const assert = require('node:assert/strict');
const penrose = require('../assets/js/penrose-tiling.js');

test('Penrose P2/P3 subdivision expands triangle count monotonically', () => {
  const t0 = penrose.createSunWheel();
  assert.equal(t0.length, 10);
  const t1 = penrose.subdivide(t0);
  assert.equal(t1.length, 20);
  const t2 = penrose.subdivide(t1);
  assert.equal(t2.length, 50);
});

test('penrose-tiling exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/penrose-tiling.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/penrose-tiling.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/penrose-tiling.css'), 'utf8')), false);
});

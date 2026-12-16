const test = require('node:test');
const assert = require('node:assert/strict');
const { CytomicSVF } = require('../assets/js/zdf-svf-filter.js');

test('Cytomic TPT SVF remains bounded near Nyquist and preserves DC passband', () => {
  const svf = new CytomicSVF(48000, 1000, 0.707);
  let last = null;
  for (let i = 0; i < 600; i++) {
    last = svf.processSample(1.0);
    assert.ok(Number.isFinite(last.lp) && Math.abs(last.lp) < 5);
  }
  assert.ok(Math.abs(last.lp - 1.0) < 1e-3, `Expected DC LP -> 1.0, got ${last.lp}`);

  const nyq = new CytomicSVF(48000, 23000, 12);
  for (let i = 0; i < 200; i++) {
    const out = nyq.processSample(i % 2 === 0 ? 1 : -1);
    assert.ok(Number.isFinite(out.hp) && Math.abs(out.hp) < 50);
  }
});

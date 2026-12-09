const test = require('node:test');
const assert = require('node:assert/strict');
const { schlickFresnel, tracePixel } = require('../assets/js/montecarlo-pathtracer-2d.js');

test('Schlick Fresnel is bounded in [0, 1] and tracePixel accumulates finite radiance', () => {
  for (let c = 0; c <= 1.0; c += 0.25) {
    const f = schlickFresnel(c, 1.5);
    assert.ok(f >= 0 && f <= 1);
  }
  const rad = tracePixel(0.5, 0.6, 32, true);
  assert.ok(Number.isFinite(rad) && rad > 0);
});

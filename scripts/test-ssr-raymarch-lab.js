const test = require('node:test');
const assert = require('node:assert/strict');
const SSR = require('../assets/js/ssr-raymarch-lab.js');

test('SSR reflection vector law R = I - 2(I.N)N and height-buffer hit bounds', () => {
  const r = SSR.reflect(Math.SQRT1_2, -Math.SQRT1_2, 0, 1);
  assert.ok(Math.abs(r.x - Math.SQRT1_2) < 1e-12);
  assert.ok(Math.abs(r.y - Math.SQRT1_2) < 1e-12);

  const heights = new Float32Array(64).fill(10);
  heights[30] = 25;
  const hit = SSR.marchHeightBuffer(heights, 10, 15, 1, 0.2, 40, 1);
  assert.equal(hit.hit, true);
  assert.ok(hit.x >= 0 && hit.x < 64);
});

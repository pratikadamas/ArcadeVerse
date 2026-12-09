const test = require('node:test');
const assert = require('node:assert/strict');
const { reflect, traceCircularBilliard } = require('../assets/js/sinai-billiards-chaos.js');

test('specular reflection preserves unit speed and circular billiard stays on unit circle', () => {
  const [rx, ry] = reflect(1, -1, 0, 1);
  assert.deepEqual([rx, ry], [1, 1]);

  const res = traceCircularBilliard(0.2, 0.1, 0.65, 10);
  assert.ok(Math.abs(res.finalSpeed - 1.0) < 1e-6);
  const last = res.pts[res.pts.length - 1];
  assert.ok(Math.abs(Math.hypot(last.x, last.y) - 1.0) < 1e-6);
});

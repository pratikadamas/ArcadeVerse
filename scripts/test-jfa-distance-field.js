const test = require('node:test');
const assert = require('node:assert/strict');
const JFA = require('../assets/js/jfa-distance-field.js');

test('JFA distance field matches brute-force Euclidean distance on test seeds', () => {
  const N = 32;
  const seeds = [{ x: 5, y: 7 }, { x: 24, y: 20 }, { x: 14, y: 28 }];
  const res = JFA.computeJFA(N, seeds);

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let minD = Infinity;
      for (const s of seeds) {
        const d = Math.hypot(x - s.x, y - s.y);
        if (d < minD) minD = d;
      }
      assert.ok(Math.abs(res.dist[y * N + x] - minD) < 1e-4, `Mismatch at (${x},${y})`);
    }
  }
});

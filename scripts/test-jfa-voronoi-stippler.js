const test = require('node:test');
const assert = require('node:assert/strict');
const { jumpFloodingVoronoi, lloydRelaxStep } = require('../assets/js/jfa-voronoi-stippler.js');

test('JFA Voronoi matches brute-force nearest seed and Lloyd relaxation reduces energy', () => {
  const w = 16;
  const h = 16;
  const seeds = [{ x: 3, y: 3 }, { x: 12, y: 4 }, { x: 8, y: 12 }];
  const jfa = jumpFloodingVoronoi(w, h, seeds);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < seeds.length; i++) {
        const d = (x - seeds[i].x) ** 2 + (y - seeds[i].y) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
      const jfaIdx = jfa[y * w + x];
      const dJfa = (x - seeds[jfaIdx].x) ** 2 + (y - seeds[jfaIdx].y) ** 2;
      assert.ok(Math.abs(dJfa - bestD) <= 2, `JFA distance ${dJfa} vs brute ${bestD}`);
    }
  }

  const e1 = lloydRelaxStep(w, h, seeds);
  const e2 = lloydRelaxStep(w, h, seeds);
  assert.ok(e2 <= e1);
});

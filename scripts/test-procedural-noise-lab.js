'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { SeededNoise } = require('../assets/js/procedural-noise-lab.js');

describe('SeededNoise — determinism, bounds & Worley F1 <= F2', () => {
  it('produces deterministic repeatable output for same seed', () => {
    const n1 = new SeededNoise(999);
    const n2 = new SeededNoise(999);
    assert.strictEqual(n1.perlin3D(1.2, 3.4, 5.6), n2.perlin3D(1.2, 3.4, 5.6));
    assert.strictEqual(n1.fbm3D(0.5, 0.5, 0.5), n2.fbm3D(0.5, 0.5, 0.5));
  });

  it('satisfies Worley F1 <= F2 and bounded Perlin output', () => {
    const n = new SeededNoise(42);
    for (let i = 0; i < 30; i++) {
      const v = n.perlin3D(i * 0.37, i * 0.19, 0.5);
      assert.ok(v >= -1.5 && v <= 1.5);
      const w = n.worley2D(i * 0.41, i * 0.29);
      assert.ok(w.f1 <= w.f2);
    }
  });
});

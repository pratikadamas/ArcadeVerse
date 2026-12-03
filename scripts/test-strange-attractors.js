const test = require('node:test');
const assert = require('node:assert');
const StrangeAttractors = require('../assets/js/strange-attractors.js');

test('StrangeAttractors exports expected mathematical step functions and classes', () => {
  assert.ok(typeof StrangeAttractors.stepClifford === 'function');
  assert.ok(typeof StrangeAttractors.stepDeJong === 'function');
  assert.ok(typeof StrangeAttractors.stepLorenzRK4 === 'function');
  assert.ok(StrangeAttractors.AttractorPlotter);
  assert.ok(StrangeAttractors.PRESETS);
});

test('stepClifford generates bounded deterministic coordinates', () => {
  const p1 = StrangeAttractors.stepClifford(0.1, 0.1, -1.4, 1.6, 1.0, 0.7);
  assert.ok(Number.isFinite(p1.x));
  assert.ok(Number.isFinite(p1.y));

  // Range of sin(a*y) + c*cos(a*x) is bounded by [-1 - |c|, 1 + |c|]
  assert.ok(Math.abs(p1.x) <= 2.5);
  assert.ok(Math.abs(p1.y) <= 2.5);
});

test('stepDeJong generates bounded coordinates', () => {
  const p = StrangeAttractors.stepDeJong(0.1, 0.1, 1.4, -2.3, 2.4, -2.1);
  assert.ok(Number.isFinite(p.x));
  assert.ok(Number.isFinite(p.y));
  assert.ok(Math.abs(p.x) <= 2.0);
  assert.ok(Math.abs(p.y) <= 2.0);
});

test('stepLorenzRK4 computes smooth numerical integration step', () => {
  const next = StrangeAttractors.stepLorenzRK4(1.0, 1.0, 1.0, 10, 28, 8 / 3, 0.01);
  assert.ok(Number.isFinite(next.x));
  assert.ok(Number.isFinite(next.y));
  assert.ok(Number.isFinite(next.z));
});

test('AttractorPlotter samples batches and accumulates density without NaN explosions', () => {
  const plotter = new StrangeAttractors.AttractorPlotter(100, 100, { type: 'clifford' });
  plotter.sampleBatch(5000);

  assert.ok(plotter.maxDensity > 0, 'Density histogram must accumulate points');

  for (let i = 0; i < plotter.density.length; i++) {
    assert.ok(Number.isFinite(plotter.density[i]));
    assert.ok(!Number.isNaN(plotter.density[i]));
  }
});

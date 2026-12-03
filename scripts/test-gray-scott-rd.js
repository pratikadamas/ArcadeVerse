const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Gray-Scott reaction-diffusion CSS and JS files exist', () => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'gray-scott-rd.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'gray-scott-rd.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.grayscott-studio-wrapper'), 'Contains wrapper class');
  assert.ok(css.includes('#grayscott-canvas'), 'Contains canvas reference');
});

test('9-point Laplacian weights sum exactly to zero on uniform fields', () => {
  const { LAPLACIAN_WEIGHTS, GrayScottSimulation } = require('../assets/js/gray-scott-rd.js');

  // Sum of weights: center + 4 * adjacent + 4 * diagonal
  const total = LAPLACIAN_WEIGHTS.center + 4 * LAPLACIAN_WEIGHTS.adjacent + 4 * LAPLACIAN_WEIGHTS.diagonal;
  assert.ok(Math.abs(total) < 1e-7, `Laplacian kernel weights must sum to 0, got ${total}`);

  // Test on uniform grid
  const sim = new GrayScottSimulation(20, 20);
  sim.u.fill(0.75);
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 20; x++) {
      const lap = sim.laplacian(sim.u, x, y);
      assert.ok(Math.abs(lap) < 1e-6, `Laplacian on uniform field must be 0, got ${lap}`);
    }
  }
});

test('Concentrations U and V remain strictly clamped within [0, 1]', () => {
  const { GrayScottSimulation } = require('../assets/js/gray-scott-rd.js');
  const sim = new GrayScottSimulation(30, 30);

  // Run 50 PDE steps
  for (let s = 0; s < 50; s++) {
    sim.step();
  }

  for (let i = 0; i < sim.size; i++) {
    assert.ok(sim.u[i] >= 0.0 && sim.u[i] <= 1.0, `U concentration ${sim.u[i]} out of [0, 1]`);
    assert.ok(sim.v[i] >= 0.0 && sim.v[i] <= 1.0, `V concentration ${sim.v[i]} out of [0, 1]`);
  }
});

test('Steady-state trivial unperturbed equilibrium (U=1, V=0) is preserved', () => {
  const { GrayScottSimulation } = require('../assets/js/gray-scott-rd.js');
  const sim = new GrayScottSimulation(15, 15);
  // Pure unseeded state: U = 1, V = 0
  sim.u.fill(1.0);
  sim.v.fill(0.0);

  sim.step();
  sim.step();

  for (let i = 0; i < sim.size; i++) {
    assert.strictEqual(sim.v[i], 0.0, 'V must remain 0 with zero initial seed');
    assert.strictEqual(sim.u[i], 1.0, 'U must remain 1 at trivial equilibrium');
  }
});

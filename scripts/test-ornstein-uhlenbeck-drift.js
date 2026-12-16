const test = require('node:test');
const assert = require('node:assert/strict');
const { simulateEnsemble, stationaryVariance } = require('../assets/js/ornstein-uhlenbeck-drift.js');

test('Ornstein-Uhlenbeck ensemble converges to stationary mean mu and variance sigma^2/(2*theta)', () => {
  const theta = 3.0;
  const mu = 1.5;
  const sigma = 1.2;
  const paths = simulateEnsemble(400, 220, { theta, mu, sigma, dt: 0.02, x0: mu });
  const finals = paths.map((p) => p[p.length - 1]);
  const mean = finals.reduce((a, b) => a + b, 0) / finals.length;
  const variance = finals.reduce((a, b) => a + (b - mean) ** 2, 0) / finals.length;
  const expectedVar = stationaryVariance(theta, sigma);

  assert.ok(Math.abs(mean - mu) < 0.12, `Mean ${mean} deviated from ${mu}`);
  assert.ok(Math.abs(variance - expectedVar) < 0.08, `Variance ${variance} deviated from ${expectedVar}`);
});

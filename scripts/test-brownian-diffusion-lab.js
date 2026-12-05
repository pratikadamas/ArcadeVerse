const test = require('node:test');
const assert = require('node:assert/strict');
const Brownian = require('../assets/js/brownian-diffusion-lab.js');

test('2D Brownian ensemble MSD scales linearly as 4*D*t with unbiased mean', () => {
  const ens = Brownian.createEnsemble(1000, { D: 1.5, seed: 7 });
  for (let i = 0; i < 100; i++) {
    Brownian.stepOverdamped(ens, 0.02);
  }
  const stats = Brownian.computeMSD(ens);
  const expectedMSD = 4 * ens.D * ens.time;
  const relErr = Math.abs(stats.msd - expectedMSD) / expectedMSD;
  assert.ok(relErr < 0.15, `MSD ${stats.msd} too far from 4Dt=${expectedMSD}`);
  assert.ok(Math.abs(stats.meanX) < 0.3 && Math.abs(stats.meanY) < 0.3, 'Mean displacement should be near 0');
});

test('Langevin integrator advances time and produces positive diffusion', () => {
  const ens = Brownian.createEnsemble(200, { D: 1.0, gamma: 3.0, seed: 99 });
  for (let i = 0; i < 50; i++) {
    Brownian.stepLangevin(ens, 0.02);
  }
  const stats = Brownian.computeMSD(ens);
  assert.ok(stats.msd > 0.1, 'Langevin MSD should grow over time');
});

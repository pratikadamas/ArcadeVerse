const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ch = require('../assets/js/cahn-hilliard-spinodal-lab.js');

test('strict global mass conservation within 1e-6', () => {
  const sim = ch.createSimulation(32, { kappa: 0.6, dt: 0.02, seed: 101 });
  const initialMass = sim.computeTotalMass();
  sim.step(50);
  const finalMass = sim.computeTotalMass();
  assert.ok(Math.abs(finalMass - initialMass) < 1e-6, `mass drift ${Math.abs(finalMass - initialMass)} exceeded 1e-6`);
});

test('monotonic free-energy decrease', () => {
  const sim = ch.createSimulation(32, { kappa: 0.6, dt: 0.015, seed: 77 });
  let prevEnergy = sim.computeFreeEnergy();
  for (let i = 0; i < 10; i++) {
    sim.step(5);
    const e = sim.computeFreeEnergy();
    assert.ok(e <= prevEnergy + 1e-9, `expected free energy to decrease: ${e} <= ${prevEnergy}`);
    prevEnergy = e;
  }
});

test('bounded order parameter phi', () => {
  const sim = ch.createSimulation(32, { kappa: 0.6, dt: 0.015, seed: 55 });
  sim.step(60);
  for (let i = 0; i < sim.phi.length; i++) {
    assert.ok(Number.isFinite(sim.phi[i]));
    assert.ok(sim.phi[i] >= -1.05 && sim.phi[i] <= 1.05, `phi[${i}] = ${sim.phi[i]} out of bounds`);
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/cahn-hilliard-spinodal-lab.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/cahn-hilliard-spinodal-lab.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

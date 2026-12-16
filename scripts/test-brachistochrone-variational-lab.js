const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const bvl = require('../assets/js/brachistochrone-variational-lab.js');

test('exact analytical cycloid descent-time match', () => {
  const R = 1.5;
  const g = 9.81;
  const tExact = bvl.analyticalCycloidTime(R, g);
  const sim = bvl.simulateCycloidBead(R, 0.01, g, 0.0005);
  assert.ok(Math.abs(sim.arrivalTime - tExact) < 1e-3, `expected ${tExact}, got ${sim.arrivalTime}`);

  const endPt = bvl.cycloidPoint(R, Math.PI);
  const tRamp = bvl.simulateLinearRamp(endPt.x, endPt.y, g);
  assert.ok(tExact < tRamp, `cycloid (${tExact}) must be faster than straight ramp (${tRamp})`);
});

test('invariant tautochrone arrival time regardless of starting drop height', () => {
  const R = 1.0;
  const g = 9.81;
  const tExact = bvl.analyticalCycloidTime(R, g);
  const startAngles = [0.05, 0.8, 1.5, 2.2];

  for (const theta0 of startAngles) {
    const sim = bvl.simulateCycloidBead(R, theta0, g, 0.0005);
    assert.ok(
      Math.abs(sim.arrivalTime - tExact) < 1e-3,
      `tautochrone arrival at theta0=${theta0} (${sim.arrivalTime}) must match ${tExact}`
    );
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/brachistochrone-variational-lab.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/brachistochrone-variational-lab.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

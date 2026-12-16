const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const vba = require('../assets/js/vortex-blob-aerofoil.js');

test('exact total circulation balance between bound aerofoil and shed wake blobs', () => {
  const sim = vba.createAerofoilSim({ aoaDeg: 10 });
  sim.step();
  sim.setAngleOfAttack(15);
  sim.step();
  sim.setAngleOfAttack(-5);
  sim.step();

  const bal = sim.getCirculationBalance();
  assert.ok(Math.abs(bal.total) < 1e-12, `expected Kelvin total circulation 0, got ${bal.total}`);
  assert.ok(sim.wakeBlobs.length >= 3);
});

test('smooth Krasny core desingularization at r = 0', () => {
  const vCenter = vba.krasnyInducedVelocity(1.0, 2.0, 1.0, 2.0, 5.0, 0.1);
  assert.equal(vCenter.u, 0);
  assert.equal(vCenter.v, 0);

  const vNear = vba.krasnyInducedVelocity(1.01, 2.0, 1.0, 2.0, 5.0, 0.1);
  assert.ok(Number.isFinite(vNear.u) && Number.isFinite(vNear.v));
  assert.ok(Math.hypot(vNear.u, vNear.v) < 10);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/vortex-blob-aerofoil.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/vortex-blob-aerofoil.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

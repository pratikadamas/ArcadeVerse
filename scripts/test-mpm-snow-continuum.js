const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mpm = require('../assets/js/mpm-snow-continuum.js');

test('total linear momentum conservation during P2G/G2P transfers', () => {
  const sim = mpm.createMpmSim({ gridN: 32, dt: 0.01, gravity: 0 });
  sim.addSnowBlock(16, 16, 2, 2, 3.5, -1.25);

  const pBefore = sim.computeParticleMomentum();
  sim.p2g();
  const gMom = sim.computeGridMomentum();
  sim.g2p();
  const pAfter = sim.computeParticleMomentum();

  assert.ok(Math.abs(gMom.px - pBefore.px) < 1e-6, `P2G px mismatch: ${gMom.px} vs ${pBefore.px}`);
  assert.ok(Math.abs(gMom.py - pBefore.py) < 1e-6, `P2G py mismatch: ${gMom.py} vs ${pBefore.py}`);
  assert.ok(Math.abs(pAfter.px - pBefore.px) < 1e-6, `G2P px mismatch: ${pAfter.px} vs ${pBefore.px}`);
  assert.ok(Math.abs(pAfter.py - pBefore.py) < 1e-6, `G2P py mismatch: ${pAfter.py} vs ${pBefore.py}`);
});

test('SVD yield clamp bounds and positive deformation Jacobian', () => {
  const thetaC = 0.025;
  const thetaS = 0.0075;
  const extremeF = [1.8, 0.25, -0.15, 0.4];
  const clamped = mpm.clampPlasticity(extremeF, thetaC, thetaS);

  for (const s of clamped.S) {
    assert.ok(s >= 1 - thetaC - 1e-12 && s <= 1 + thetaS + 1e-12, `singular value ${s} out of clamp bounds`);
  }
  assert.ok(clamped.det > 0, `expected positive deformation Jacobian, got ${clamped.det}`);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/mpm-snow-continuum.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/mpm-snow-continuum.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

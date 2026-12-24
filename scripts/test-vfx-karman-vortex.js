const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const vkv = require('../assets/js/vfx-karman-vortex.js');

test('Lamb-Oseen singularity guard at r=0 and velocity clamping', () => {
  const zero = vkv.lambOseenVelocity(50, 50, 50, 50, 900, 12);
  assert.deepEqual(zero, { u: 0, v: 0 });

  const wake = vkv.createKarmanWake({ maxVortices: 8, maxParticles: 40, maxSpeed: 90 });
  for (let i = 0; i < 30; i++) wake.step(0.03);
  assert.ok(wake.getVortexCount() >= 2);
  assert.equal(wake.vGamma[0], -wake.vGamma[1]);

  const vel = wake.velocityAt(80, 100);
  assert.ok(Math.hypot(vel.u, vel.v) <= 90 + 1e-6);
});

test('reduced-motion and hidden-tab shouldAnimate guards', () => {
  assert.equal(vkv.shouldAnimate({ matchMedia: () => ({ matches: true }) }, null), false);
  assert.equal(vkv.shouldAnimate(null, { hidden: true }), false);
  assert.equal(vkv.shouldAnimate(null, {
    hidden: false,
    documentElement: { classList: { contains: (c) => c === 'a11y-reduced-motion' } }
  }), false);
  assert.equal(vkv.shouldAnimate(null, {
    hidden: false,
    body: { classList: { contains: (c) => c === 'arcade-reduced-motion' } }
  }), false);
  assert.equal(vkv.shouldAnimate(null, { hidden: false }), true);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/vfx-karman-vortex.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/vfx-karman-vortex.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});

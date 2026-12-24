const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ves = require('../assets/js/vfx-eulerian-smoke.js');

test('finite divergence bounds and buoyancy smoke plume step', () => {
  const grid = ves.createSmokeGrid(32);
  grid.injectSource(16, 26, 3, 0.7, 1.0);
  for (let i = 0; i < 6; i++) {
    grid.step(0.1);
  }
  const maxDiv = grid.computeMaxDivergence();
  assert.ok(Number.isFinite(maxDiv) && maxDiv < 0.25, `expected bounded divergence < 0.25, got ${maxDiv}`);
});

test('reduced-motion and hidden-tab shouldAnimate guards', () => {
  assert.equal(ves.shouldAnimate({ matchMedia: () => ({ matches: true }) }, null), false);
  assert.equal(ves.shouldAnimate(null, { hidden: true }), false);
  assert.equal(ves.shouldAnimate(null, {
    hidden: false,
    documentElement: { classList: { contains: (c) => c === 'a11y-reduced-motion' } }
  }), false);
  assert.equal(ves.shouldAnimate(null, {
    hidden: false,
    body: { classList: { contains: (c) => c === 'arcade-reduced-motion' } }
  }), false);
  assert.equal(ves.shouldAnimate(null, { hidden: false }), true);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/vfx-eulerian-smoke.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/vfx-eulerian-smoke.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});

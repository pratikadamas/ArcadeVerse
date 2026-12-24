const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const vlc = require('../assets/js/vfx-lenia-cellular.js');

test('Gaussian growth mapping bounds [-1, 1] and peak at u = mu', () => {
  assert.equal(vlc.gaussianGrowth(0.15, 0.15, 0.02), 1);
  const far = vlc.gaussianGrowth(0.9, 0.15, 0.02);
  assert.ok(far >= -1 && far < 0);
});

test('toroidal 2D ring-kernel evolution keeps all cells in [0, 1]', () => {
  const sim = vlc.createLeniaGrid(24);
  for (let s = 0; s < 10; s++) sim.step();
  for (let i = 0; i < sim.grid.length; i++) {
    assert.ok(Number.isFinite(sim.grid[i]) && sim.grid[i] >= 0 && sim.grid[i] <= 1);
  }
});

test('reduced-motion and hidden-tab shouldAnimate guards', () => {
  assert.equal(vlc.shouldAnimate({ matchMedia: () => ({ matches: true }) }, null), false);
  assert.equal(vlc.shouldAnimate(null, { hidden: true }), false);
  assert.equal(vlc.shouldAnimate(null, {
    hidden: false,
    documentElement: { classList: { contains: (c) => c === 'a11y-reduced-motion' } }
  }), false);
  assert.equal(vlc.shouldAnimate(null, {
    hidden: false,
    body: { classList: { contains: (c) => c === 'arcade-reduced-motion' } }
  }), false);
  assert.equal(vlc.shouldAnimate(null, { hidden: false }), true);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/vfx-lenia-cellular.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/vfx-lenia-cellular.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});

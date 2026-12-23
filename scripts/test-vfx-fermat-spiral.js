const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const vfs = require('../assets/js/vfx-fermat-spiral.js');

test('exact Vogel/Fermat spiral polar coordinates', () => {
  const scale = 5.0;
  const dots = vfs.generateFermatSpiral(25, { scale, phase: 0 });
  assert.equal(dots.length, 25);
  assert.equal(dots[0].r, 0);
  assert.equal(dots[0].x, 0);
  assert.equal(dots[0].y, 0);

  for (let i = 1; i < dots.length; i++) {
    assert.ok(Math.abs(dots[i].r - scale * Math.sqrt(i)) < 1e-12);
    assert.ok(Math.abs(dots[i].theta - i * vfs.GOLDEN_ANGLE_RAD) < 1e-12);
    assert.ok(Number.isFinite(dots[i].dotRadius) && dots[i].dotRadius >= 1.2);
  }
});

test('boundary inputs and reduced-motion/hidden-tab guards', () => {
  assert.deepEqual(vfs.generateFermatSpiral(0), []);
  assert.deepEqual(vfs.generateFermatSpiral(-5), []);

  assert.equal(vfs.shouldAnimate({ matchMedia: () => ({ matches: true }) }, null), false);
  assert.equal(vfs.shouldAnimate(null, { hidden: true }), false);
  assert.equal(vfs.shouldAnimate(null, {
    hidden: false,
    documentElement: { classList: { contains: (c) => c === 'a11y-reduced-motion' } }
  }), false);
  assert.equal(vfs.shouldAnimate(null, {
    hidden: false,
    body: { classList: { contains: (c) => c === 'arcade-reduced-motion' } }
  }), false);
  assert.equal(vfs.shouldAnimate(null, { hidden: false }), true);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/vfx-fermat-spiral.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/vfx-fermat-spiral.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});

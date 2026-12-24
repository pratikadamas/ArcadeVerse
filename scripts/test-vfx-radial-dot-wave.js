const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const vrdw = require('../assets/js/vfx-radial-dot-wave.js');

test('grid sample count cap (<= 900) and bounded dot radii', () => {
  const field = vrdw.sampleWaveField(100, 100, null, 0.5);
  assert.ok(field.dots.length <= 900, `expected <= 900 samples, got ${field.dots.length}`);

  for (const d of field.dots) {
    assert.ok(d.amp >= -1 && d.amp <= 1);
    assert.ok(d.radius >= 0.5 && d.radius <= 4.11);
  }
});

test('reduced-motion and hidden-tab shouldAnimate guards', () => {
  assert.equal(vrdw.shouldAnimate({ matchMedia: () => ({ matches: true }) }, null), false);
  assert.equal(vrdw.shouldAnimate(null, { hidden: true }), false);
  assert.equal(vrdw.shouldAnimate(null, {
    hidden: false,
    documentElement: { classList: { contains: (c) => c === 'a11y-reduced-motion' } }
  }), false);
  assert.equal(vrdw.shouldAnimate(null, {
    hidden: false,
    body: { classList: { contains: (c) => c === 'arcade-reduced-motion' } }
  }), false);
  assert.equal(vrdw.shouldAnimate(null, { hidden: false }), true);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/vfx-radial-dot-wave.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/vfx-radial-dot-wave.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});

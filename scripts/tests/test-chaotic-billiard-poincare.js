const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cbp = require('../../assets/standalone/js/chaotic-billiard-poincare.js');

test('exact specular reflection normal dot preservation', () => {
  const vx = 3.2;
  const vy = -1.7;
  const nx = Math.SQRT1_2;
  const ny = Math.SQRT1_2;

  const dotBefore = vx * nx + vy * ny;
  const ref = cbp.reflectVelocity(vx, vy, nx, ny);
  const dotAfter = ref.vx * nx + ref.vy * ny;

  assert.ok(Math.abs(dotAfter + dotBefore) < 1e-12, `expected ${dotAfter} === -${dotBefore}`);
  assert.ok(Math.abs(Math.hypot(ref.vx, ref.vy) - Math.hypot(vx, vy)) < 1e-12);
});

test('perimeter arc-length parameterization [0, 1) and kinetic energy invariance', () => {
  const sim = cbp.simulateBilliard(200, {
    straightHalf: 0.8,
    radius: 1.0,
    x0: 0.1,
    y0: 0.2,
    vx0: 1.2,
    vy0: 0.9
  });

  const e0 = 0.5 * (1.2 * 1.2 + 0.9 * 0.9);
  const eFinal = 0.5 * (sim.finalState.vx ** 2 + sim.finalState.vy ** 2);
  assert.ok(Math.abs(eFinal - e0) < 1e-9, `kinetic energy drifted: ${eFinal} vs ${e0}`);

  for (const p of sim.poincare) {
    assert.ok(p.s >= 0 && p.s < 1, `arc-length s=${p.s} out of [0, 1)`);
    assert.ok(p.sinAlpha >= -1 && p.sinAlpha <= 1, `sinAlpha=${p.sinAlpha} out of [-1, 1]`);
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/chaotic-billiard-poincare.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../features/chaotic-billiard-poincare_pratikadamas/feature.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ctb = require('../../assets/standalone/js/clothoid-track-builder.js');

test('Fresnel C(t) and S(t) odd symmetry and limit convergence toward 0.5', () => {
  const pos = ctb.fresnelCS(1.2);
  const neg = ctb.fresnelCS(-1.2);
  assert.ok(Math.abs(pos.c + neg.c) < 1e-12);
  assert.ok(Math.abs(pos.s + neg.s) < 1e-12);

  const lim = ctb.fresnelCS(50);
  assert.ok(Math.abs(lim.c - 0.5) < 0.01, `expected C(50) near 0.5, got ${lim.c}`);
  assert.ok(Math.abs(lim.s - 0.5) < 0.01, `expected S(50) near 0.5, got ${lim.s}`);
});

test('C2 curvature continuity at clothoid joins and bounded speed profiles', () => {
  const sharp = ctb.buildClothoidTrack({ radius: 80, spiralLen: 10, speed: 28 });
  const smooth = ctb.buildClothoidTrack({ radius: 80, spiralLen: 100, speed: 28 });

  assert.equal(smooth.samples[0].kappa, 0);
  const endSample = smooth.samples[smooth.samples.length - 1];
  assert.ok(Math.abs(endSample.kappa - smooth.targetKappa) < 1e-9);
  assert.ok(smooth.maxJerk < sharp.maxJerk, 'longer clothoid transition must reduce lateral jerk');

  for (const pt of smooth.samples) {
    assert.ok(pt.speed >= 5 && pt.speed <= 80);
    assert.ok(Number.isFinite(pt.latG));
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/clothoid-track-builder.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../features/clothoid-track-builder_pratikadamas/feature.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

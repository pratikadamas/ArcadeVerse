const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const bds = require('../assets/js/bspline-deboor-studio.js');

test('partition-of-unity sum equals 1 across parameter domain', () => {
  const n = 5;
  const p = 3;
  const knots = bds.buildClampedKnots(n, p);
  const us = [0, 0.15, 0.5, 0.85, 1.0];
  for (const u of us) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const b = bds.coxDeBoorBasis(i, p, u, knots);
      assert.ok(b >= 0);
      sum += b;
    }
    assert.ok(Math.abs(sum - 1.0) < 1e-12, `expected partition of unity 1.0 at u=${u}, got ${sum}`);
  }
});

test('invariance of curve points before and after Boehm knot insertion', () => {
  const ctrlPts = [
    { x: 0, y: 0 },
    { x: 100, y: 200 },
    { x: 250, y: -50 },
    { x: 400, y: 150 },
    { x: 500, y: 0 }
  ];
  const p = 3;
  const knots = bds.buildClampedKnots(ctrlPts.length, p);
  const inserted = bds.insertKnotBoehm(0.42, ctrlPts, knots, p);

  assert.equal(inserted.ctrlPts.length, ctrlPts.length + 1);
  assert.equal(inserted.knots.length, knots.length + 1);

  for (let s = 0; s <= 10; s++) {
    const u = s / 10;
    const pBefore = bds.evaluateBSpline(u, ctrlPts, knots, p);
    const pAfter = bds.evaluateBSpline(u, inserted.ctrlPts, inserted.knots, p);
    assert.ok(Math.abs(pBefore.x - pAfter.x) < 1e-9);
    assert.ok(Math.abs(pBefore.y - pAfter.y) < 1e-9);
  }
});

test('clamped endpoint interpolation', () => {
  const ctrlPts = [
    { x: 25, y: 80 },
    { x: 120, y: 20 },
    { x: 240, y: 190 },
    { x: 350, y: 40 }
  ];
  const p = 3;
  const knots = bds.buildClampedKnots(ctrlPts.length, p);
  const start = bds.evaluateBSpline(0, ctrlPts, knots, p);
  const end = bds.evaluateBSpline(1, ctrlPts, knots, p);
  assert.ok(Math.hypot(start.x - ctrlPts[0].x, start.y - ctrlPts[0].y) < 1e-9);
  assert.ok(Math.hypot(end.x - ctrlPts[3].x, end.y - ctrlPts[3].y) < 1e-9);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/bspline-deboor-studio.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/bspline-deboor-studio.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

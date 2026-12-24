const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wmd = require('../../assets/standalone/js/welzl-min-disc.js');

function exhaustiveMinDisc(points) {
  let best = { x: 0, y: 0, r: Infinity };
  const n = points.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const c2 = wmd.circleFrom2(points[i], points[j]);
      if (c2.r < best.r && points.every((p) => wmd.isInside(c2, p))) best = c2;
      for (let k = j + 1; k < n; k++) {
        const c3 = wmd.circleFrom3(points[i], points[j], points[k]);
        if (c3.r < best.r && points.every((p) => wmd.isInside(c3, p))) best = c3;
      }
    }
  }
  return best;
}

test('containment invariant and minimal radius optimality vs exhaustive search', () => {
  const points = [
    { x: 10, y: 20 },
    { x: 85, y: 15 },
    { x: 110, y: 75 },
    { x: 45, y: 95 },
    { x: 55, y: 50 },
    { x: 30, y: 40 },
    { x: 70, y: 60 }
  ];

  const disc = wmd.welzlMinDisc(points, 99);
  for (const p of points) {
    const d = Math.hypot(p.x - disc.x, p.y - disc.y);
    assert.ok(d <= disc.r + 1e-6, `point (${p.x},${p.y}) outside disc: ${d} > ${disc.r}`);
  }

  const ref = exhaustiveMinDisc(points);
  assert.ok(Math.abs(disc.r - ref.r) < 1e-6, `expected minimal radius ${ref.r}, got ${disc.r}`);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/welzl-min-disc.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/css/welzl-min-disc.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

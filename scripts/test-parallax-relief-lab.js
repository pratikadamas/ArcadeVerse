const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const prl = require('../assets/js/parallax-relief-lab.js');

test('monotonic ray-depth progression during linear coarse march', () => {
  const res = prl.rayMarchRelief(0.5, 0.5, { x: 0.4, y: 0.2, z: 0.8 }, {
    pattern: 'cobble',
    linearSteps: 16,
    binarySteps: 6
  });
  assert.ok(res.depthTrace.length >= 1);
  for (let i = 1; i < res.depthTrace.length; i++) {
    assert.ok(res.depthTrace[i] > res.depthTrace[i - 1], 'ray depth must increase monotonically');
  }
});

test('exact binary refinement interval convergence', () => {
  const res = prl.rayMarchRelief(0.25, 0.25, { x: 0.5, y: 0.3, z: 0.7 }, {
    pattern: 'brick',
    linearSteps: 16,
    binarySteps: 6
  });
  const widths = res.intervalWidths;
  assert.equal(widths.length, 7);
  for (let i = 1; i < widths.length; i++) {
    assert.ok(Math.abs(widths[i] - widths[i - 1] * 0.5) < 1e-12, 'interval must halve each binary step');
  }
});

test('tangent-space normal preservation (unit length and positive nz)', () => {
  const pts = [
    [0.15, 0.2],
    [0.5, 0.5],
    [0.75, 0.8]
  ];
  for (const [u, v] of pts) {
    const n = prl.computeTangentNormal(u, v, 'cobble', 0.14);
    const len = Math.hypot(n.x, n.y, n.z);
    assert.ok(Math.abs(len - 1) < 1e-9, `expected unit normal, got length ${len}`);
    assert.ok(n.z > 0, `expected positive nz, got ${n.z}`);
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/parallax-relief-lab.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/parallax-relief-lab.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});

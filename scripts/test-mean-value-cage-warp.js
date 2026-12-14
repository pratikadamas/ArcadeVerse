const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mvc = require('../assets/js/mean-value-cage-warp.js');

test('exact partition-of-unity weight sum (= 1)', () => {
  const cage = mvc.createDefaultCage();
  const samples = [
    [320, 210],
    [220, 160],
    [410, 250],
    [260, 280]
  ];
  for (const [px, py] of samples) {
    const w = mvc.computeMeanValueWeights(px, py, cage);
    assert.equal(w.length, cage.length);
    const sum = w.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-12, `expected weight sum 1, got ${sum}`);
  }
});

test('linear precision reproduction on interior samples', () => {
  const cage = mvc.createDefaultCage();
  const samples = [
    [320, 210],
    [200, 180],
    [430, 220]
  ];
  for (const [px, py] of samples) {
    const w = mvc.computeMeanValueWeights(px, py, cage);
    const pt = mvc.deformPoint(w, cage);
    assert.ok(Math.abs(pt.x - px) < 1e-9, `expected x=${px}, got ${pt.x}`);
    assert.ok(Math.abs(pt.y - py) < 1e-9, `expected y=${py}, got ${pt.y}`);
  }
});

test('singularity-safe boundary fallback on vertex and edge', () => {
  const cage = mvc.createDefaultCage();
  // Vertex hit
  const wV = mvc.computeMeanValueWeights(cage[2].x, cage[2].y, cage);
  assert.equal(wV[2], 1);
  assert.equal(wV.reduce((a, b) => a + b, 0), 1);

  // Midpoint of edge 0 -> 1
  const mx = (cage[0].x + cage[1].x) * 0.5;
  const my = (cage[0].y + cage[1].y) * 0.5;
  const wE = mvc.computeMeanValueWeights(mx, my, cage);
  assert.ok(Math.abs(wE[0] - 0.5) < 1e-9);
  assert.ok(Math.abs(wE[1] - 0.5) < 1e-9);
  assert.ok(Math.abs(wE.reduce((a, b) => a + b, 0) - 1) < 1e-9);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/mean-value-cage-warp.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/mean-value-cage-warp.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
